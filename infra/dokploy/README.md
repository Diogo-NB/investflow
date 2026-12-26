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
one. Going back past `v2.0.0` needs a backup (see
[Release 2.0.0](#release-200)).

The same workflow with the current version redeploys without a release, for
example after changing the Dokploy environment or domains. The compose
service's **Deploy** button in Dokploy does the same.

## If a migration fails

The API stays down, and the log of `investflow-migrate` names the migration and the cause. The
migrations before it stay applied. Until the failed one is resolved, every version refuses to start:

1. Check what it left behind. One that ran in a transaction changed nothing; one that adds a value to a
   type may have added it, so add what is missing by hand.
2. Mark it as not applied, or, if you completed it by hand, as applied (`--applied`), with the
   `DATABASE_URL` from Dokploy:

   ```sh
   docker run --rm --network dokploy-network -e DATABASE_URL='<url>' \
     ghcr.io/diogo-nb/investflow-api:production node_modules/.bin/prisma migrate resolve \
     --rolled-back <migration> --config=prisma/prisma.config.ts
   ```

3. Fix the cause and release again, or run the **Rollback** workflow, if the older version works with the
   migrations that stayed applied.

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

## Release 2.0.0

Version 2.0.0 starts with an empty database. Nothing is converted: no offer, simulation, plan, curve, or
stored index value survives. Users stay, because they live in Keycloak. No version before it can read the
new database. If the wipe is forgotten, a migration stops the release.

`<postgres container>` is the shared PostgreSQL's, and `<importer container>` is that of
`investflow-index-values-importer`; `docker ps` shows both. The `docker` commands run in a shell on the VPS.
The `aws` and `pnpm` ones run in an up-to-date checkout of `main`, signed in to the account, after
`export AWS_PROFILE=<profile> AWS_REGION=sa-east-1`.

In this order:

1. **Keep everyone out.** In Keycloak, in the `investflow` realm, turn off **Enabled** on every user except
   your own, and do not use the app yourself until step 9. In Dokploy, disable every schedule job of
   `investflow-index-values-importer`, the monthly survey ones included. Leave the API running. Wait until the
   access tokens already issued expire (realm settings, **Tokens**, **Access Token Lifespan**).

2. **Wait until no event is left**, so that none reaches the new database. The outbox must have none to publish:

   ```sh
   docker exec <postgres container> psql -U investflow investflow \
     -c 'SELECT count(*) FROM outbox_events WHERE published_at IS NULL'
   ```

   Then every queue must show `0 0`, the messages waiting and the ones being handled. The counts are
   approximate, so run it twice, a minute apart:

   ```sh
   for queue in simulation-calculations simulation-recalculations curve-published-index-values; do
     for name in "$queue.fifo" "$queue-dlq.fifo"; do
       url=$(aws sqs get-queue-url --queue-name "$name" --query QueueUrl --output text)
       echo "$name" $(aws sqs get-queue-attributes --queue-url "$url" --output text \
         --attribute-names ApproximateNumberOfMessages ApproximateNumberOfMessagesNotVisible \
         --query 'Attributes.[ApproximateNumberOfMessages,ApproximateNumberOfMessagesNotVisible]')
     done
   done
   ```

   Messages in a dead-letter queue stay until deleted. Look at them, then empty that queue:
   `aws sqs purge-queue --queue-url <url>`, which takes up to a minute.

3. **Back up the database**, and check that the file lists its tables:

   ```sh
   docker exec <postgres container> pg_dump -U investflow -Fc investflow > investflow-v1.2.0.dump
   docker exec -i <postgres container> pg_restore --list < investflow-v1.2.0.dump | grep -c 'TABLE DATA'
   ```

   The wipe also deletes the system offers, the ones every user sees, and no later step creates them again. Keep this
   list if it answers any, to decide what to create after the release:

   ```sh
   docker exec <postgres container> psql -U investflow investflow -c "SELECT title_type, issuer_name, maturity_date,
     redemption_type, remuneration_type, rate_value FROM offer WHERE owner_id IS NULL AND deleted_at IS NULL"
   ```

4. **Deploy the AWS stack**, from `main`:

   ```sh
   pnpm nx run infra-aws:diff
   pnpm nx run infra-aws:deploy
   ```

   Only the event patterns of the `simulation-recalculations` and `curve-published-index-values` rules change.
   It comes before the release because an event no rule matches is lost with no error or alarm, and a survey
   already stored is not imported again.

5. **Stop the old containers:** **Stop** in the compose service in Dokploy. `docker ps` must list none of its
   containers. The site is down from here until step 7 ends.

6. **Empty the database.** First check that the command reaches the right one:

   ```sh
   docker exec <postgres container> psql -U investflow investflow -c "SELECT current_database(), current_user,
     (SELECT count(*) FROM simulation) AS simulations, (SELECT count(*) FROM offer) AS offers,
     (SELECT count(*) FROM pg_stat_activity
       WHERE datname = current_database() AND pid <> pg_backend_pid()) AS other_connections"
   ```

   It must answer `investflow` twice, the numbers of simulations and offers you expect, and no other
   connection. Then empty it:

   ```sh
   docker exec <postgres container> psql -U investflow investflow \
     -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public'
   ```

   Both statements run in one transaction, inside the `investflow` database and as its owner, who has no rights
   over another project's. The new schema belongs to that user, so the migrations can create the tables.
   Check that nothing is left; it must answer `Did not find any relations.`:

   ```sh
   docker exec <postgres container> psql -U investflow investflow -c '\dt'
   ```

7. **Publish**, as in [Release](#release). The log of `investflow-migrate` must end with
   `Post-migration scripts: 0`, and both health checks must answer.

8. **Import everything**, one command at a time, in the morning, São Paulo time (see "Dates ahead of today" in
   [Messaging Transport](../../docs/architecture/messaging.md)). After each one that has a comment, wait until
   this query shows that date, normally within a minute. **Do not run the next one before**: the years of the
   CDI and the SELIC applied out of order lose the earlier one for good
   (see [Import the index values](#import-the-index-values)).

   ```sh
   docker exec <postgres container> psql -U investflow investflow -c "SELECT h.index,
     min(i.start_date) AS published_from, max(i.end_date) AS published_to, f.survey_date
     FROM index_history h JOIN index_history_interval i ON i.history_id = h.id
     JOIN index_forecast f ON f.index = h.index AND f.owner_id IS NULL
     GROUP BY h.index, f.survey_date ORDER BY h.index"
   ```

   ```sh
   docker exec <importer container> node main.js --index=CDI --start-date=2024-01-03 --end-date=2024-12-31 # CDI 2024-12-31
   docker exec <importer container> node main.js --index=CDI --end-date=2025-12-31 # CDI 2025-12-31
   docker exec <importer container> node main.js --index=CDI # CDI, last business day published

   docker exec <importer container> node main.js --index=SELIC --start-date=2024-01-03 --end-date=2024-12-31 # SELIC 2024-12-31
   docker exec <importer container> node main.js --index=SELIC --end-date=2025-12-31 # SELIC 2025-12-31
   docker exec <importer container> node main.js --index=SELIC # SELIC, last business day published

   docker exec <importer container> node main.js --index=IPCA --start-date=2023-01-01 --end-date=2023-12-31 # IPCA 2023-12-31
   docker exec <importer container> node main.js --index=IPCA --end-date=2024-12-31 # IPCA 2024-12-31
   docker exec <importer container> node main.js --index=IPCA --end-date=2025-12-31 # IPCA 2025-12-31
   docker exec <importer container> node main.js --index=IPCA # IPCA, end of the last month published

   docker exec <importer container> node main.js --index=USD_PTAX_SELL --start-date=2024-01-02
   docker exec <importer container> node main.js --index=SELIC_TARGET --start-date=<today>

   docker exec <importer container> node import-index-forecast-survey.js --index=IPCA # survey_date of the IPCA
   docker exec <importer container> node import-index-forecast-survey.js --index=SELIC_TARGET # survey_date of the SELIC and the CDI
   ```

   Each logs `<index>: imported`, or `<index>: imported the survey of <date>`. The dollar and the target SELIC
   are only stored, so the query does not show them and there is nothing to wait for.
   **Earlier dates cannot be added later.**

   **In 2027**, add a run with `--end-date=2026-12-31` before the last one of the CDI, the SELIC, and the IPCA,
   and wait for it like the others (`2026-12-31`; for the IPCA, the last month of 2026 published). A run that
   finds nothing new changes nothing.

9. **Check:**
   - The query above shows the CDI and the SELIC from 2024-01-02 and the IPCA from 2023-01-01, all up to the last
     published day, and a `survey_date` on the three.
   - In the app, a simulation that pays the CDI, one that pays the SELIC, one that pays the IPCA, and one with a
     fixed rate become "Atualizado".
   - Every queue is empty, with the loop of step 2.

10. **Open it again.** In Dokploy, enable the schedule jobs and add the ones missing from
    [the table](#import-the-index-values): the monthly survey of the `SELIC_TARGET` is new. In Keycloak, enable the
    users. Pages left open must be reloaded, and assistants must read the tools again.

**If publishing fails halfway,** the API stays down and the log of `investflow-migrate` says why. Fix the cause,
repeat step 6, and publish again: a new release, or **Deploy** in the compose service when the images did not
change. Emptying the database also forgets the failed migration, so there is nothing to mark as resolved. The same applies when the
wipe was forgotten and the migration stopped with `The database must be emptied before this version`.

**To go back to `v1.2.0`,** losing everything saved since the backup:

1. Do steps 1, 2, and 5 again, so that no event of this version reaches the old one.
2. Empty the database with the command of step 6, and restore the backup into it:

   ```sh
   docker exec -i <postgres container> pg_restore -U investflow -d investflow --exit-on-error < investflow-v1.2.0.dump
   ```

3. Deploy the AWS stack again, from a checkout of the tag `v1.2.0`: the rules of 2.0.0 do not match the events of
   its curves.
4. Run the **Rollback** workflow with `v1.2.0`, then enable the jobs and the users. Leave the monthly survey of
   the `SELIC_TARGET` disabled, since that version does not know it.

## Import the index values

`investflow-index-values-importer` stores what the Banco Central published and
updates the histories of the CDI, the SELIC, and the IPCA through the API; the target
SELIC (`SELIC_TARGET`) and the dollar (`USD_PTAX_SELL`) are only stored. Its second command,
`import-index-forecast-survey.js`, stores the latest Focus survey, and the API applies it to the market's forecasts. The migrations
create the three histories, each with its first value only (`/indices` shows them); a new database needs
the imports of step 8 in [Release 2.0.0](#release-200).

One **Compose** schedule job per row runs in Dokploy, on the service
`investflow-index-values-importer`, in São Paulo time:

| Command                                                     | When               | Cron           |
| ----------------------------------------------------------- | ------------------ | -------------- |
| `node main.js --index=SELIC`                                | Weekdays, 09:00    | `0 9 * * 1-5`  |
| `node main.js --index=SELIC_TARGET`                         | Weekdays, 09:30    | `30 9 * * 1-5` |
| `node main.js --index=USD_PTAX_SELL`                        | Weekdays, 10:00    | `0 10 * * 1-5` |
| `node main.js --index=IPCA`                                 | Weekdays, 11:00    | `0 11 * * 1-5` |
| `node main.js --index=CDI`                                  | Weekdays, 12:00    | `0 12 * * 1-5` |
| `node import-index-forecast-survey.js --index=IPCA`         | On the 15th, 11:30 | `30 11 15 * *` |
| `node import-index-forecast-survey.js --index=SELIC_TARGET` | On the 15th, 11:45 | `45 11 15 * *` |

- **Hours.** The SELIC and CDI values appear in the API the morning after their date: SELIC was there
  by 08:36 and the CDI by 11:26 in the one day sampled. A value that arrives
  after its job's run waits for the next day's run, so move a job later if needed, but keep the jobs apart: they share one 256 MB
  container and a run peaks at 173 MiB. Monday's `SELIC_TARGET` run also stores
  the weekend, and a value after a Copom decision waits for the Banco Central
  to publish it. The IBGE releases a month's IPCA around the 10th of the next
  one, at 09:00; the other days' runs find nothing and write nothing.
- **Surveys once a month,** because each one recalculates every simulation on the market's forecast of its index, and on
  the 15th, because the month's IPCA is out by then.
- **Resuming.** A run without `--start-date` starts the day after the last stored date, and fails with
  "Informe a data inicial" if there is none. A start date already stored fails the run, and a later one
  leaves a gap: the CDI and the SELIC keep the previous rate over the missing days, and the IPCA rejects
  every month after a missing one.
- **One year per run, oldest first,** when catching up across a new year (`--end-date=<year>-12-31`, then without it). Each year
  is a message of its own, and when a later one is applied first, the CDI and the SELIC ignore the whole year before it, with
  no error, and importing again does not bring it back. After each run, wait until `/indices` shows the index
  published up to that year's last business day.

To check a job, look for `imported` in its log. A new value appears in `published_index_value` and as the last one of
the index in `/indices` within about a minute, once the API's poller publishes it; a `SELIC_TARGET` or
`USD_PTAX_SELL` value changes no index there. A new survey appears under "Previsão do mercado", in the page of the IPCA,
or of both the CDI and the SELIC for the target SELIC's, with its date.

A failed run exits with 1, shows only in the job's logs, and the next run
catches up. A message in `curve-published-index-values-dlq.fifo` can be moved
back with an SQS redrive within its 14-day retention:

- **Of the CDI or the SELIC:** it changes nothing if a later value was already applied.
- **Of the IPCA:** it does change the history, which accepts no later month before it (see "Published index values" in
  [Messaging Transport](../../docs/architecture/messaging.md)).
- **Of a survey:** it updates the forecast. When only the SELIC shows the new date, the update of the CDI's failed, and
  the SELIC's is not touched again.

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
