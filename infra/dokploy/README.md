# Production runbook

How to release, roll back, and set up InvestFlow's production deployment.
What runs where, and why, is in
[Production Deployment](../../docs/architecture/deployment.md).

## Release

1. Merge pull requests to `main` with a Conventional Commit title
   (`feat: …`, `fix: …`): the squash commit takes it, and Release Please
   reads it to pick the version and write the changelog.
2. Release Please keeps a `chore(main): release X.Y.Z` pull request open
   with the version bump and `CHANGELOG.md`. Merge it once CI is green to
   release; it publishes the GitHub release `vX.Y.Z`.
3. The **Release** workflow checks, publishes the images as `:vX.Y.Z`,
   points `:production` at them, and asks Dokploy to deploy. A green run
   means Dokploy queued the deploy; whether it succeeded is in the compose
   service's **Deployments** tab in Dokploy.
4. Check `https://investflow.diogo-nb.com.br/api/health-check` and
   `https://mcp.investflow.diogo-nb.com.br/health-check`.

## Roll back

Actions → **Rollback** → Run workflow with the version to restore. It
rebuilds nothing: it points `:production` at that version and deploys.
Migrations are not undone, so the version must work with the current
schema; check the migrations released since it before rolling back past
one.

The same workflow with the current version redeploys without a release, for
example after changing the Dokploy environment or domains. The compose
service's **Deploy** button in Dokploy does the same.

## If a post-migration script fails

The API stays down, and the log of `investflow-migrate` says `Post-migration script <id> failed`,
with the cause. The script changed nothing, and the SQL migrations before it are applied. Either:

- Fix the script and release again. The deploy runs only the scripts that have not run.
- Run the **Rollback** workflow, if the older version works with the new schema.

Before deleting a script from the repository, check that production ran it:

```sh
docker exec <postgres container> psql -U investflow investflow \
  -c 'SELECT id, finished_at, output FROM post_migration_script_runs ORDER BY finished_at'
```

What they are is in
[Production Deployment](../../docs/architecture/deployment.md#post-migration-scripts).

## Release the monthly balances

`v1.2.0` replaces the daily balances of every simulation result with monthly
ones and deletes the days. It also adds the offers that pay the CDI or the SELIC
plus a rate. `v1.1.0` and older cannot read either, so **do not roll back to
them**: the Rollback workflow does not refuse, but calculations, and editing,
deleting, or showing the balances of a calculated simulation, would fail, and a
user with one of the new offers could not open Ofertas or Simulações.

Before it, deploy the AWS stack, as in
[Import the IPCA forecast](#import-the-ipca-forecast).

1. Just before publishing the release, back up the database from a shell on the
   VPS, and check that the file is not empty:

   ```sh
   docker exec <postgres container> pg_dump -U investflow -Fc investflow > investflow-v1.1.0.dump
   ```

2. Publish the release. The API, the web app, and the MCP server are down while
   it deploys, as in every release. Calculations requested just before wait in
   the queue, without using up their retries, and finish by themselves within
   about a minute of the API starting.
3. Reload any page of the web app left open during the release: the old one fails
   when opening a month and does not know the new offers.

If `investflow-migrate` fails, the API stays down until this is done. Its log
names the migration that failed, and what to do depends on whether the days are
still in the database.

**`20261224021754_store_simulation_balances_by_month`, or one before it:** they
are, and the migration that failed changed nothing. For the monthly balances, the
log says how many results did not match.

1. Mark the migration as not applied, with the `DATABASE_URL` from Dokploy.
   Until then every version refuses to start:

   ```sh
   docker run --rm --network dokploy-network -e DATABASE_URL='<url>' \
     ghcr.io/diogo-nb/investflow-api:v1.2.0 node_modules/.bin/prisma migrate resolve \
     --rolled-back <migration> --config=prisma/prisma.config.ts
   ```

2. Run the **Rollback** workflow with `v1.1.0`. Only here is that safe.

**`20261224023501_add_index_plus_rate_remunerations`:** they are gone, so do not
roll back; finish the release instead. One of its two values may have been added,
and running it again would then fail.

1. Add what is missing, from a shell on the VPS:

   ```sh
   docker exec <postgres container> psql -U investflow investflow \
     -c "ALTER TYPE investment_remuneration_type ADD VALUE IF NOT EXISTS 'CDI_PLUS'" \
     -c "ALTER TYPE investment_remuneration_type ADD VALUE IF NOT EXISTS 'SELIC_PLUS'"
   ```

2. Mark the migration as applied: the `docker run` command above, with
   `--applied` instead of `--rolled-back`.
3. Press **Deploy** in the compose service in Dokploy.

To return to `v1.1.0` after the release succeeded, stop the API, restore the
backup into an emptied database, and then run the Rollback workflow. Everything
saved since the backup is lost.

## Import the index values

`investflow-index-values-importer` stores what the Banco Central published and
updates the histories of the CDI, the SELIC, and the IPCA through the API; the target
SELIC (`SELIC_TARGET`) and the dollar (`USD_PTAX_SELL`) are only stored. Before its
first release, run `pnpm nx run infra-aws:deploy` for its queue. The migrations create the three histories, each with its first value only (`/indices` shows them).

1. Once for each index, after the release, from a shell on the VPS, starting
   the day after the last published value `/indices` shows. In production that was 2026-10-31:

   ```sh
   docker exec <importer container> node main.js --index=CDI --start-date=2026-10-31
   docker exec <importer container> node main.js --index=SELIC --start-date=2026-10-31
   ```

   **One year per run, oldest first**, also in any later run that catches up across a new year. Each year is a message of its
   own, and when a later one is applied first, the CDI and the SELIC ignore the whole year before it, with no error, and
   importing again does not bring it back. After each run, wait until `/indices` shows the index published up to that
   year's last business day. A new database starts on 2024-01-03; for the CDI, then the same for the SELIC:

   ```sh
   docker exec <importer container> node main.js --index=CDI --start-date=2024-01-03 --end-date=2024-12-31
   docker exec <importer container> node main.js --index=CDI --end-date=2025-12-31
   docker exec <importer container> node main.js --index=CDI
   ```

   From 2027 on, add a run with `--end-date` for each year completed since.

   The target SELIC has no earlier history to load, so its first run starts on
   the day it runs. Run it in the morning, São Paulo time (see "Dates ahead of
   today" in [Messaging Transport](../../docs/architecture/messaging.md)):

   ```sh
   docker exec <importer container> node main.js --index=SELIC_TARGET --start-date=<today>
   ```

   The dollar's first run, after the release that adds it, starts where the
   values of the CDI and the SELIC do. Earlier dates cannot be added later:

   ```sh
   docker exec <importer container> node main.js --index=USD_PTAX_SELL --start-date=2024-01-02
   ```

   The IPCA's history is imported one year per run, oldest first. Earlier months
   cannot be added later. After each run, wait until `/indices` shows the IPCA
   published up to that year's last month (31/12, or the last published month for
   the last run) before the next one:

   ```sh
   docker exec <importer container> node main.js --index=IPCA --start-date=2023-01-01 --end-date=2023-12-31
   docker exec <importer container> node main.js --index=IPCA --end-date=2024-12-31
   docker exec <importer container> node main.js --index=IPCA --end-date=2025-12-31
   docker exec <importer container> node main.js --index=IPCA
   ```

   If it runs after January 2027 is published, around 2027-02-10, add
   `--end-date=2026-12-31` to the last command and run it once more without it.

   A run without `--start-date` starts the day after the last stored date. A
   start date already stored fails the run, and a later one leaves a gap: the
   CDI and the SELIC keep the previous rate over the missing days, and the IPCA rejects every month after a missing one.

2. In Dokploy, add one **Compose** schedule job per index on the service
   `investflow-index-values-importer`, on weekdays, at the hours below, in São Paulo time.

   | Index         | Command                              | Time  | Cron           |
   | ------------- | ------------------------------------ | ----- | -------------- |
   | SELIC         | `node main.js --index=SELIC`         | 09:00 | `0 9 * * 1-5`  |
   | SELIC_TARGET  | `node main.js --index=SELIC_TARGET`  | 09:30 | `30 9 * * 1-5` |
   | USD_PTAX_SELL | `node main.js --index=USD_PTAX_SELL` | 10:00 | `0 10 * * 1-5` |
   | IPCA          | `node main.js --index=IPCA`          | 11:00 | `0 11 * * 1-5` |
   | CDI           | `node main.js --index=CDI`           | 12:00 | `0 12 * * 1-5` |

   The SELIC and CDI values appear in the API the morning after their date: SELIC was there
   by 08:36 and the CDI by 11:26 in the one day sampled. A value that arrives
   after its job's run waits for the next day's run, so check the first runs and
   move a job later if needed, but keep the jobs apart: they share one 256 MB
   container and a run peaks at 173 MiB. Monday's `SELIC_TARGET` run also stores
   the weekend, and a value after a Copom decision waits for the Banco Central
   to publish it. The IBGE releases a month's IPCA around the 10th of the next
   one, at 09:00; the other days' runs find nothing and write nothing. A run before step 1 fails with
   "Informe a data inicial" and writes nothing.

3. Check that a run logs `SELIC: imported`, `CDI: imported`, or `IPCA: imported`, and that a new
   value appears in `published_index_value` and as the last one of the index in `/indices` within
   about a minute, once the API's poller publishes it. A `SELIC_TARGET` or
   `USD_PTAX_SELL` run changes no index there.

A failed run exits with 1, shows only in the job's logs, and the next run
catches up. A message in `curve-published-index-values-dlq.fifo` can be moved
back with an SQS redrive within its 14-day retention, but changes nothing if a
later value was already applied. An `IPCA` one does change the history, which
accepts no later month before it (see "Published index values" in
[Messaging Transport](../../docs/architecture/messaging.md)).

## Import the IPCA forecast

`import-index-forecast-survey.js`, in the importer's image, stores the latest
Focus survey, and the API applies it to the market's forecast of the IPCA. For the release that adds it, in this order:

1. **Deploy the AWS stack by hand, from `main`, before publishing the release:**
   `pnpm nx run infra-aws:deploy`. Review it with `infra-aws:diff` first: only the
   event pattern of the `curve-published-index-values` rule changes, and it
   matches nothing until the new importer runs.
2. Publish the release.
3. Once the IPCA reaches the last published month (see above), run the
   first import from a shell on the VPS:

   ```sh
   docker exec <importer container> node import-index-forecast-survey.js --index=IPCA
   ```

   It logs `IPCA: imported the survey of <date>`. Within about a minute, the page of the IPCA in `/indices` shows "Previsão do mercado" with that
   date. If they do not, look at `curve-published-index-values-dlq.fifo`.

4. Last, add the **Compose** schedule job in Dokploy, on the service
   `investflow-index-values-importer`: `node import-index-forecast-survey.js
--index=IPCA`, cron `30 11 15 * *`, São Paulo time. Once a month, because every
   survey recalculates all simulations on the market's IPCA, and on the 15th, because the
   month's IPCA is out by then.

**An import before step 1 is lost with no error or alarm:** the event is published,
matches no rule, and running the command again answers that the survey is already
stored. Do step 1, then run it again once the Banco Central publishes a newer
survey, normally on the next Monday. The same recovers a survey dropped by a
rollback to a version without this feature.

## Import the CDI and SELIC forecast

The same command with `--index=SELIC_TARGET` stores the latest Focus survey of the
target SELIC. The API applies it to the market's forecast of the SELIC,
and then to that of the CDI, through an event the first one raises. For the
release that adds it, in this order:

1. **Deploy the AWS stack by hand, from `main`, before the first import:**
   `pnpm nx run infra-aws:deploy`. Review it with `infra-aws:diff` first: the
   event patterns of the `curve-published-index-values` and `simulation-recalculations` rules change (see below). It can be done
   before the release, since the running version raises no event of the new types.
2. Publish the release.
3. In `/indices`, check that the CDI and the SELIC reach the last business
   day published.
4. Run the first import from a shell on the VPS:

   ```sh
   docker exec <importer container> node import-index-forecast-survey.js --index=SELIC_TARGET
   ```

   It logs `SELIC_TARGET: imported the survey of <date>`. Within about a minute, the pages of **both** indexes show "Previsão do mercado" with that date, and the
   simulations on them are recalculated, most of them to lower values.

5. Add the **Compose** schedule job in Dokploy, on the service
   `investflow-index-values-importer`: `node import-index-forecast-survey.js
--index=SELIC_TARGET`, cron `45 11 15 * *`, São Paulo time. It is 15 minutes after
   the IPCA's because the two share one 256 MB container.

If only the SELIC shows the new date:

- **A message is in `curve-published-index-values-dlq.fifo`:** the update of the CDI's
  forecast failed. Fix the cause and move the message back; the SELIC's is not
  touched again.
- **The queue is empty:** the import ran before step 1. The event of the SELIC's forecast
  matched no rule and was lost with no error or alarm, and running the command again
  answers that the survey is already stored. Do step 1, then run it again once the
  Banco Central publishes a newer survey, normally on the next Monday. Until then the
  CDI keeps its earlier forecast, or its last rate if it has none.

If neither shows it, the update of the SELIC's forecast failed, and its message is in the same
dead-letter queue. Moving it back updates both.

## Release the index forecasts

Version 2.0.0 turns users' curves into forecasts, for good. **No version before it can read the database afterwards**, and the
old curves are not kept. In this order:

1. **Check what will change**, with two read-only queries on the running version. First, whether the migrations can run:

   ```sql
   SELECT
     (SELECT string_agg(i::text, ', ') FROM unnest(enum_range(NULL::economic_index)) AS i
       WHERE (SELECT count(*) FROM curve c WHERE c.owner_id IS NULL AND c.deleted_at IS NULL
         AND c.index = i AND c.name = i::text) <> 1) AS indexes_without_one_curve,
     (SELECT string_agg(c.id::text, ', ') FROM curve c
       WHERE (c.owner_id IS NOT NULL OR (c.deleted_at IS NULL AND c.name = c.index::text))
         AND NOT EXISTS (SELECT 1 FROM curve_interval i WHERE i.curve_id = c.id)) AS curves_without_intervals,
     (SELECT count(*) FROM simulation s JOIN curve c ON c.id = s.curve_id
       WHERE c.owner_id IS NULL AND (c.deleted_at IS NOT NULL OR c.name <> c.index::text)) AS on_other_system_curves,
     (SELECT count(*) FROM simulation WHERE curve_id IS NOT NULL AND deleted_at IS NULL) AS calculations_requested,
     (SELECT count(*) FROM simulation WHERE curve_id IS NULL AND deleted_at IS NULL) AS fixed_rate_simulations;
   ```

   `indexes_without_one_curve` and `curves_without_intervals` must be empty and `on_other_system_curves` zero. Otherwise a
   migration stops, with the ones before it already applied, or an index is left without published values. A curve without
   intervals counts even when it is a user's deleted one.
   `calculations_requested` must be below 10,000, because one script requests them all (see
   [Post-migration scripts](../../docs/architecture/deployment.md#post-migration-scripts)).

   Then, what happens to the simulations on users' curves:

   ```sql
   WITH published AS (
     SELECT c.index, min(i.start_date) AS first_day, max(i.end_date) AS last_day,
       (array_agg(i.value ORDER BY i.start_date DESC))[1] AS last_value
     FROM curve c JOIN curve_interval i ON i.curve_id = c.id
     WHERE c.owner_id IS NULL AND c.deleted_at IS NULL AND c.name = c.index::text
     GROUP BY c.index
   ), own AS (
     SELECT c.id, c.index, c.deleted_at, p.first_day, p.last_day, p.last_value,
       min(i.start_date) AS own_first_day,
       (array_agg(i.value ORDER BY i.start_date DESC) FILTER (WHERE i.start_date <= p.last_day + 1))[1] AS next_day_value,
       count(*) FILTER (WHERE i.start_date > p.last_day) AS later_changes,
       min(i.start_date) FILTER (WHERE i.start_date > p.last_day) AS next_change,
       (array_agg(i.value ORDER BY i.start_date DESC) FILTER (WHERE i.start_date <= p.last_day))[1] AS last_day_value,
       min(i.value) FILTER (WHERE i.start_date > p.last_day) AS lowest_later_value,
       max(i.value) FILTER (WHERE i.start_date > p.last_day) AS highest_later_value
     FROM curve c
     JOIN curve_interval i ON i.curve_id = c.id
     LEFT JOIN published p ON p.index = c.index
     WHERE c.owner_id IS NOT NULL
     GROUP BY c.id, p.first_day, p.last_day, p.last_value
   ), used AS (
     SELECT o.*, s.id AS simulation_id, s.investment_date, f.maturity_date,
       -- An IPCA title reads up to two months before the month it starts in.
       CASE WHEN o.index = 'IPCA'
         THEN (date_trunc('month', s.investment_date)
           - CASE WHEN extract(day FROM f.maturity_date) < 15 THEN interval '2 months' ELSE interval '1 month' END)::date
         ELSE s.investment_date END AS first_read
     FROM own o
     JOIN simulation s ON s.curve_id = o.id AND s.deleted_at IS NULL
     JOIN offer f ON f.id = s.offer_id
   ), judged AS (
     SELECT u.*,
       u.first_read < u.first_day AS stops,
       u.first_read < u.own_first_day AS starts,
       EXISTS (
         SELECT 1 FROM curve_interval mine
         JOIN curve c ON c.index = u.index AND c.owner_id IS NULL AND c.deleted_at IS NULL AND c.name = c.index::text
         JOIN curve_interval pub ON pub.curve_id = c.id
         WHERE mine.curve_id = u.id AND mine.value <> pub.value
           AND greatest(mine.start_date, pub.start_date, u.first_read) <= least(
             CASE WHEN mine.start_date = (SELECT max(x.start_date) FROM curve_interval x WHERE x.curve_id = u.id)
               THEN u.last_day ELSE mine.end_date END, pub.end_date, u.maturity_date - 1)
       ) AS past_differs,
       u.index <> 'IPCA' AND u.next_day_value <> u.last_value AND u.next_change > u.last_day + 1
         AND u.investment_date < u.next_change AND u.maturity_date > u.last_day + 1
         AND EXISTS (SELECT 1 FROM curve_interval x WHERE x.curve_id = u.id
           AND x.start_date > u.last_day AND x.value <> u.next_day_value) AS near_future_differs
     FROM used u WHERE u.deleted_at IS NULL
   )
   SELECT o.index, o.first_day AS published_from, o.last_day AS published_to,
     count(*) FILTER (WHERE o.deleted_at IS NULL) AS user_curves,
     -- The value on the last published day, and the later ones unless all repeat it.
     count(*) FILTER (WHERE o.deleted_at IS NULL AND 120 < (o.last_day_value IS NOT NULL)::int
       + CASE WHEN o.lowest_later_value = o.last_day_value AND o.highest_later_value = o.last_day_value
           THEN 0 ELSE o.later_changes END) AS over_120_changes,
     (SELECT count(*) FROM judged j WHERE j.index = o.index) AS simulations,
     (SELECT count(*) FROM judged j WHERE j.index = o.index AND j.stops) AS stop_calculating,
     (SELECT count(*) FROM judged j WHERE j.index = o.index AND NOT j.stops AND j.starts) AS start_calculating,
     (SELECT count(*) FROM judged j WHERE j.index = o.index AND NOT j.stops AND NOT j.starts
       AND (j.past_differs OR j.near_future_differs)) AS other_result,
     (SELECT count(*) FROM used u WHERE u.index = o.index AND u.deleted_at IS NOT NULL) AS on_deleted_curves
   FROM own o
   GROUP BY o.index, o.first_day, o.last_day
   ORDER BY o.index;
   ```

   | Column              | Simulations that                                                                                        |
   | ------------------- | ------------------------------------------------------------------------------------------------------- |
   | `stop_calculating`  | May start before the first published value: they calculate today only because the user typed the past   |
   | `start_calculating` | May start to calculate: the curve starts after the first date they may read                             |
   | `other_result`      | May get another figure: the curve's past was not the published one, or the published rate holds a while |
   | `on_deleted_curves` | Ask today for another curve, and will ask for another forecast                                          |

   For the IPCA the first three count candidates: the query assumes the earliest month a title may read, so it also counts
   some that read only later months and do not change. `stop_calculating` is never too low. If it is above zero, run the
   migrations and the script on a copy of the database and see which of them stop there. If any does, either older published
   values are imported first, which needs a change of its own, or the loss is accepted. `over_120_changes` counts curves
   whose forecast can be renamed but not edited until it has at most 120 changes.

2. **Deploy the AWS stack by hand, from `main`, before publishing the release:** `pnpm nx run infra-aws:deploy`, reviewed with
   `infra-aws:diff`. The patterns of the `simulation-recalculations` and `curve-published-index-values` rules change. One
   deploy covers this and the step above when both are pending.
3. **Back up the database** just before publishing, and check that the file is not empty.
4. Publish the release. The migrations convert the curves, and the script `20261226-recalculate-forecast-simulations`
   requests a calculation of every simulation on an index.
5. Check that each user's curve is now a forecast in the page of its index, that no simulation stays
   "Desatualizado" or "Calculando", and that the
   dead-letter queues are empty. Fixed-rate simulations are not calculated again and stay "Atualizado".
6. Change a value of a forecast in use: its simulations must be recalculated within seconds.
7. Reload the pages left open, and have assistants read the tools again. The API refuses the requests of an old page that
   still sends a curve.

If the API's log says `No @OnEvent('CurveValuesChanged')`, a change of a curve made just before the release was still in the queue.
It is safe: the script calculated its simulations.

If the stack was not deployed first, the new events match no rule and are lost with no error or alarm. A simulation
on a changed forecast then stays "Desatualizado". Deploy the stack; saving the simulation, changing the forecast
again, or the next published value or survey that changes the forecast recalculates it.

If `investflow-migrate` fails, its log names the migration and why. That migration changed nothing, and the ones before it stay applied. Mark it as not
applied, as in [Release the monthly balances](#release-the-monthly-balances) but with the image of this release, then fix the cause and release again. The
**Rollback** workflow with `v1.2.0` only works while `20261225011132_add_index_forecasts` and every later migration are unapplied.

**Going back to `v1.2.0`** after that needs the backup, and loses what was saved since. Pause the `SELIC_TARGET` survey job
first, since that version does not know the index.

## Set up the MCP server

Done on 2026-12-22 for `v1.0.0`; repeat it only to rebuild the setup, in this
order. Do steps 1 to 3 before the first deploy that includes
`investflow-mcp`: without `MCP_CLIENT_SECRET`, Dokploy deploys no service. For
another assistant, create a client like `investflow-mcp-claude` with that
assistant's redirect URI; nothing needs a deploy.

1. **DNS.** In personal-platform, add `"mcp.investflow"` to
   `vpsServiceNames` in `infra/aws/dns/stack.go` and to the list in
   `stack_test.go`, and deploy the DNS stack. The name must resolve before the
   deploy, or Let's Encrypt cannot issue its certificate.
2. **Keycloak.** In the production `investflow` realm, create two OpenID
   Connect clients. On both, turn on **Client authentication**, let Keycloak
   generate the secret, turn off **Full scope allowed** (Client scopes →
   the dedicated scope → Scope), and keep only the default client scopes
   `basic`, `profile`, `email`, and `acr`.

   | Setting                                     | `investflow-mcp`                                             | `investflow-mcp-claude`                                      |
   | ------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------ |
   | Purpose                                     | The server; swaps an assistant's token for an API token      | Claude's login                                               |
   | Name                                        | `InvestFlow MCP server`                                      | `Claude`                                                     |
   | Authentication flows                        | **Standard Token Exchange** only                             | **Standard flow** only                                       |
   | Valid redirect URIs                         | none                                                         | `https://claude.ai/api/mcp/auth_callback`                    |
   | PKCE method                                 | none                                                         | `S256`                                                       |
   | Optional client scopes                      | none                                                         | `offline_access`                                             |
   | **Audience** mapper, in the dedicated scope | `investflow-api-audience`, including client `investflow-api` | `investflow-mcp-audience`, including client `investflow-mcp` |

   Add both mappers to the access token and to token introspection only. Users
   need the `offline_access` realm role, part of `default-roles-investflow`;
   without it Claude's login fails.

3. **Dokploy.** Add `MCP_CLIENT_SECRET`, the secret of `investflow-mcp` (not
   Claude's), and the domain in "Dokploy setup".
4. **Release** (see above). The first one creates the
   `investflow-mcp` package as private, and Dokploy cannot pull it. Make it
   public in its GitHub settings as soon as it appears, before the workflow's
   deploy job starts, or deploy again afterwards with the **Rollback**
   workflow and the same version.
5. **Check:** `https://mcp.investflow.diogo-nb.com.br/health-check` answers
   `{"status":"ok"}`, and a request without a login answers 401 naming the
   metadata:

   ```sh
   curl -si -X POST https://mcp.investflow.diogo-nb.com.br/mcp | grep -iE '^HTTP|www-authenticate'
   ```

6. **Claude.** On the web, under Customize → Connectors, add a custom
   connector with the URL `https://mcp.investflow.diogo-nb.com.br/mcp`, the
   sign-in method OAuth with your own client, the ID `investflow-mcp-claude`,
   and that client's secret. Then sign in with an InvestFlow account. Claude
   Desktop and the mobile app use the same account's connectors.

To replace the server's secret, regenerate it in Keycloak, put it in Dokploy,
and redeploy; assistants fail in between, but stay signed in. To cut off
Claude, disable `investflow-mcp-claude`.

## Dokploy setup

The `investflow` project holds one **Compose** service (type Docker
Compose, not Stack):

- **Source:** Git, `https://github.com/Diogo-NB/investflow.git`, branch
  `main`, compose path `./infra/dokploy/compose.yaml`. Autodeploy off;
  isolated deployment off, since the file joins `dokploy-network` itself.
- **Environment:** `DATABASE_URL`
  (`postgresql://investflow:<password>@<internal host>:5432/investflow?schema=public`,
  the internal host from the PostgreSQL service in the `platform` project),
  `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ACCOUNT_ID`,
  `MCP_CLIENT_SECRET` (the `investflow-mcp` client's, from Keycloak).
- **Domains**, with HTTPS and Let's Encrypt:

  | Service          | Host                             | Path   | Internal path | Port | Strip path |
  | ---------------- | -------------------------------- | ------ | ------------- | ---- | ---------- |
  | `investflow-web` | `investflow.diogo-nb.com.br`     | `/`    | `/`           | 8080 | off        |
  | `investflow-api` | `investflow.diogo-nb.com.br`     | `/api` | `/`           | 3000 | off        |
  | `investflow-mcp` | `mcp.investflow.diogo-nb.com.br` | `/`    | `/`           | 3100 | off        |

  An internal path of `/api` on the API domain doubles the prefix: Nest
  then receives `/api/api/...` and answers 404.

- **CI access:** a Dokploy member with access only to the `investflow`
  project and API access allowed, whose API key CI uses. Called with that
  key, `GET /api/project.all` lists only `investflow`.

Domain and environment changes take effect on the next deploy.

## GitHub setup

- **Release App:** a GitHub App on the owner's account, installed on this
  repository only, with webhooks off and the repository permissions
  Contents, Pull requests, and Issues (labels) set to read and write. The
  repository variable `RELEASE_APP_CLIENT_ID` holds its client ID and the
  secret `RELEASE_APP_PRIVATE_KEY` a private key generated in its settings.
- **Ruleset `main`:** targets the default branch with no bypass; requires a
  pull request (squash only, zero approvals), the status check `Check`,
  and linear history; blocks force pushes and deletion.
- **Ruleset `release tags`:** targets `refs/tags/v*`, restricts creation,
  updates, and deletion, with the Release App as the only bypass actor.

The `production` environment, limited to `v*` tags, holds the variables
`DOKPLOY_URL` (`https://dokploy.diogo-nb.com.br`) and `DOKPLOY_COMPOSE_ID`
(the last part of the compose service's URL in Dokploy) and the secret
`DOKPLOY_API_KEY`. Every GHCR package must be public; GitHub
creates a new one as private.

## AWS

Sign in to the account first; the stack lives in `sa-east-1`.

- **Change the stack:** edit `infra/aws`, then review and deploy:

  ```sh
  pnpm nx run infra-aws:diff -- --profile <profile>
  pnpm nx run infra-aws:deploy -- --profile <profile>
  ```

  CDK asks to confirm IAM changes, so run the deploy interactively.

- **Rotate the API's access key:**
  1. `aws iam create-access-key --user-name investflow-api` (a user holds
     up to two keys).
  2. Put the new pair in Dokploy's environment and redeploy.
  3. Once the API is healthy, delete the old key with
     `aws iam delete-access-key --user-name investflow-api --access-key-id <old id>`.

- **Move to another server:** the API's key works only from the VPS's IP.
  Change `API_SOURCE_IP` in `infra/aws/src/messaging/messaging.stack.ts`
  and deploy the stack before moving the API, alongside the
  `vps.diogo-nb.com.br` record in personal-platform's DNS stack.
