# Production Deployment

Decisions dated 2026-10-30 and 2026-10-31; first release `v0.1.0` on
2026-10-31. Procedures are in the [runbook](../../infra/dokploy/README.md).

InvestFlow runs at `https://investflow.diogo-nb.com.br`, and its MCP server
at `https://mcp.investflow.diogo-nb.com.br/mcp`, on the shared
personal VPS described in `personal-platform/docs/vps-platform.md`: Dokploy
with Traefik, a shared PostgreSQL 17 (database and owner role `investflow`,
reachable only inside `dokploy-network`), and Keycloak at
`https://auth.diogo-nb.com.br` with the production `investflow` realm.
EventBridge and SQS stay on AWS in `sa-east-1`, reached over HTTPS (see
"Hosting is not tied to AWS" in [Messaging Transport](./messaging.md)).

```
PR ─▶ CI ─▶ main ─▶ release PR ─▶ release vX.Y.Z ─▶ GHCR :vX.Y.Z ─▶ :production ─▶ Dokploy API
                    (Release Please)  (pnpm check,                                   │
                                       prune, images)                                ▼
                              VPS: investflow-migrate ─▶ investflow-api ─▶ investflow-web, investflow-mcp
                                        │                   │      │
                                   PostgreSQL           EventBridge, SQS (AWS)
```

## Stack

- **One Dokploy compose service** reads
  [`infra/dokploy/compose.yaml`](../../infra/dokploy/compose.yaml) from
  `main`, with five services on the shared `dokploy-network`. Their names
  carry the project because every project on the host shares that network.
  Traefik routes `/` to `investflow-web` and `/api` to `investflow-api`
  without stripping the prefix, since Nest serves under `/api`, and the `mcp`
  subdomain to `investflow-mcp`. The backend, the web app, and the MCP server
  are released together from one tag, so one service keeps
  them on the same version and enforces their order; separate services would
  allow deploying one side alone, at the cost of that order and of a second
  deploy per release.
- **Migrations**, then the [post-migration scripts](#post-migration-scripts),
  run as the one-shot `investflow-migrate` service with the
  API image; `investflow-api` waits for it to complete successfully, so a
  failed migration stops the deploy instead of looping the API. Compose
  replaces every container before it starts the migration, so no older API
  runs beside it, and the API stays down if it fails. They cannot
  run in CI: reaching PostgreSQL from a runner would need a public port or
  an SSH key to the host. The API image therefore carries the Prisma CLI
  and its schema engine; their dependencies (Prisma Studio, PGlite,
  TypeScript, React) add about 200 MB to its 865 MB, a cost on disk and on
  the first pull only.
- **Configuration.** What is not secret is written in the compose file;
  Dokploy holds only `DATABASE_URL`, `AWS_ACCESS_KEY_ID`,
  `AWS_SECRET_ACCESS_KEY`, `MCP_CLIENT_SECRET`, and `AWS_ACCOUNT_ID`, from
  which the file builds the queue URLs. A missing one fails the deploy of
  every service, before any container is replaced. The outbox's polling and retention variables
  (`OUTBOX_POLL_MIN_INTERVAL_SECONDS`, `OUTBOX_POLL_MAX_INTERVAL_SECONDS`,
  `OUTBOX_RETENTION_INTERVAL_SECONDS`, `OUTBOX_RETENTION_DAYS`) and
  `LOG_LEVEL` pass through from Dokploy when it sets them, so they can be
  tuned without a new image; unset, the API's defaults apply. The API checks its variables when it starts and exits
  naming the ones missing or invalid
  ([Environment Configuration](./project-structure.md#environment-configuration)),
  so a bad value stops the container instead of failing a later request.
- **Memory.** Every container has a limit, and Node caps its heap below it:

  | Service                            | Limit  | Heap   | Measured                                           |
  | ---------------------------------- | ------ | ------ | -------------------------------------------------- |
  | `investflow-migrate`               | 256 MB | 128 MB | 129 MiB peak: every migration, then a small script |
  | `investflow-api`                   | 384 MB | 256 MB | 153 MiB after a calculation                        |
  | `investflow-mcp`                   | 256 MB | 128 MB | 112 MiB peak over 200 tool calls                   |
  | `investflow-web`                   | 32 MB  | —      | 10 MiB                                             |
  | `investflow-index-values-importer` | 256 MB | 128 MB | 173 MiB peak in a run                              |

  The API and web limits are the platform's memory budget. The API's
  `stop_grace_period` is 30 s because SQS long polls last up to 20 s and
  consumers finish their work before the process exits.

- **Database pool.** `PrismaService` caps its `pg` pool at 10 connections:
  the shared instance's `max_connections` (100) is split across projects,
  and with the `pg` driver adapter a `connection_limit` URL parameter has no
  effect.

- **MCP server.** `investflow-mcp` has its own hostname because its sign-in
  metadata is served at the root of the origin, under `/.well-known`. It is
  public, since Claude connects from Anthropic's cloud, and holds one secret,
  its Keycloak client's. It calls the API at `http://investflow-api:3000/api`,
  inside `dokploy-network`, and Keycloak at its public address, which tokens
  carry as their issuer. What it does is in [MCP Server](./mcp-server.md).
  The library's default `Origin` rule stays: requests
  without the header, as hosted assistants send them, pass, and web pages are
  refused.

- **Index values importer.** `investflow-index-values-importer` idles on
  `sleep infinity`, because a Dokploy Compose schedule job runs its command
  with `docker exec` and needs a running container. That keeps its environment
  and image version in this file, following releases and rollbacks, which a
  Server job calling `docker run` would not. It holds only `DATABASE_URL`: the
  API publishes its events (see "Hosts" in
  [Messaging Transport](./messaging.md)). A failed run is only in the job's
  logs and waits for the next run. Procedures are in the
  [runbook](../../infra/dokploy/README.md).

## Post-migration scripts

Decided and built 2026-12-24. Data changes that need the app's code run in the deploy, once each,
and are versioned like the SQL migrations. A SQL migration cannot use the domain or record events,
and the alternative was a command someone had to remember. Rails' `data_migrate` does the same.

| Change                                                  | Where                             |
| ------------------------------------------------------- | --------------------------------- |
| Moving rows between tables or columns, or dropping them | SQL migration, in one transaction |
| Work that needs use cases, domain rules, or events      | Post-migration script             |

- **When.** `investflow-migrate` runs them after all the SQL migrations, so a script never sees a
  column the same release drops, and before the API starts. The first failure stops the deploy, as a
  failed migration does; the SQL migrations and the scripts before it stay applied.
  Locally, `pnpm db:migrate --create-only` does not run them: a script that finds nothing to do yet
  would be recorded, and skipped once the migration is applied.
- **Once or not at all.** `PostMigrationScriptRunner` inserts the script's row in
  `post_migration_script_runs`, runs it, and completes the row, all in one unit of work with the
  script's changes and events. An overlapping run waits for that insert, then skips the script.
- **The record** follows Prisma's `_prisma_migrations`: `id` (the script's file name),
  `started_at`, `finished_at`, and `output`, what the script reported it did. The times come from the clock,
  because PostgreSQL's `now()` is the start of the transaction.
- **The id starts with a date**, the day the script was written, because the row stays after the script
  is deleted: a later script reusing the name would be skipped without an error. It does not set the
  order; the list in `post-migration-scripts.ts` does.
- **A failed run leaves no row**, unlike Prisma, which keeps the failed one and refuses to go on until
  someone resolves it by hand. A SQL migration can fail halfway, but a script's changes are always
  undone, so the next deploy can simply run it again. The error is in the service's log.
- **Where.** They are files in `apps/api/src/post-migration-scripts/`, built as a second entry of the
  API, `run-post-migration-scripts.js`, so they ship in the image the service already uses. An app of
  their own would need its own image for what is usually an empty list.
- **Events.** The process does not publish; the API's poller does once it starts.
- **Short.** A script has the 10 seconds of a unit of work and a 128 MB heap: recording 10,000 events
  fits, and 20,000 ran out of memory. Heavy work is requested by events and done by the consumers.
- **Empty database.** They also run there, so every environment follows one path.
- **Deleted once production ran them.** A SQL migration never changes, but a script uses the current
  code and would break as it evolves. Its record stays. A database older than the release that had a
  script must go through that release first.
- **Older images.** Dokploy reads the compose file from `main` even in a rollback, and versions up to
  `v1.2.0` have no scripts. The service skips them when the image lacks the migration that creates
  their table. Checking for the runner's file instead would also skip a new image that lost it. A
  spec ties the name in the compose file to the migration, since a wrong one would skip every script
  without failing.

How to write one is in the `investflow-nestjs-infrastructure` skill; what to do when one fails is in
the [runbook](../../infra/dokploy/README.md#if-a-post-migration-script-fails).

## Images

- **Build once.** A release runs `pnpm check` and prunes the API, the
  importer, and the MCP server in CI, and the Dockerfiles only copy `dist/` and install production
  dependencies, so the shipped build is the tested one. A local
  `docker build` needs the prune (or `web:build`) first. A root
  `postinstall` generates the Prisma client, so a fresh clone passes
  `pnpm check` with no setup.
- **`apps/api/package.json` is the artifact's dependency list.** The pruned
  `package.json` is copied from it, so it lists what the bundle requires at
  run time, including the Prisma CLI and `dotenv` for migrations. pnpm 10
  runs install scripts only for an allowlist read at a workspace root, so
  the Dockerfile writes its own `pnpm-workspace.yaml` allowing `prisma` and
  `@prisma/engines`, which download the schema engine.
- **Public images** in GHCR, `ghcr.io/diogo-nb/investflow-api`,
  `-web`, `-index-values-importer`, and `-mcp`. The repository is public and the images hold no secret, so the
  VPS pulls without registry credentials; a private image would need a
  classic token that reads every package of the account.
- **Base images** match `.nvmrc` (`node:24.20.0-bookworm-slim`, with
  `openssl`, which Prisma probes to pick its engine) and run unprivileged
  (`nginxinc/nginx-unprivileged`).

## Releases

- **Pull requests only** (2026-10-31). A ruleset on `main` requires a pull
  request with a green **CI** check, linear history, and squash merges, and blocks force pushes and
  deletion, with no bypass. It requires no approval: GitHub does not let
  authors approve their own pull requests, and with one collaborator a
  required approval would need a bypass that also skips CI. Require one
  approval when a second collaborator joins.
- **CI checks what a pull request affects** (2026-12-23). `ci.yml` runs the
  targets of `pnpm check` and the backend prunes with `nx affected`, on the
  changed projects and their dependents, so a documentation change runs none.
  This is safe because the ruleset requires branches to be up to date with
  `main`, and a release still checks every project. A file outside every
  project that can break one must be in `sharedGlobals` in `nx.json`, or
  changing it checks nothing. Rejected: `paths` filters on the workflow,
  because a skipped workflow never reports the required check.
- **Release Please** (2026-10-31). Every push to `main` runs
  `release-please.yml`, which keeps a release pull request with the next
  version and `CHANGELOG.md`, computed from the Conventional Commit
  messages on `main`; squash merges make the pull request title that
  message. Merging the release pull request is the release approval: it
  publishes the GitHub release `vX.Y.Z`, which creates the tag. Release
  Please acts with a GitHub App's token because pull requests and releases
  made with `GITHUB_TOKEN` start no workflows: the release pull request
  would never get its required check and the release would never deploy. A
  personal access token would work too, but expires and acts as its owner.
  A ruleset on `v*` tags lets only that App create, move, or delete them,
  so nothing deploys outside Release Please. A breaking change
  (`feat!`) raises the major version, also before 1.0; upgrading the major
  version of Node.js or NestJS is one.
- **Trigger.** A published `vX.Y.Z` release on `main` runs `release.yml`: one job checks,
  prunes, and pushes all images as `:vX.Y.Z` (one job, because artifact
  uploads drop the pruned output's empty `workspace_modules`), then
  `deploy-production.yml` deploys. `rollback.yml` deploys an earlier
  version, but not one older than `v1.0.0`, which has no MCP server image; it then fails before moving any tag. Both share one non-cancelling concurrency group, so deploys never
  overlap. Actions are pinned to commit SHAs.
- **Source archive** (2026-11-03). A published release also runs
  `source-archive.yml`, which attaches `investflow-vX.Y.Z-source.zip`
  (`git archive` of the tag) and its SHA-512 (`.sha512`, `sha512sum`
  format) to the release. The hash is what a software registration with the
  INPI files; the zip is the copy it proves, so it is published rather
  than relying on GitHub's generated source archives, whose bytes are not
  guaranteed stable. It is a separate workflow so it neither waits for nor
  affects the deploy, and it never replaces an existing asset: a re-run
  fails instead of changing an archive whose hash may already be filed.
  Releases up to `v0.4.0` have no archive.
- **Version selection.** Dokploy reads the compose file from `main`, so it
  names a moving tag, `:production`, pulled on every deploy. A deploy points
  `:production` at the version, then calls Dokploy. Setting an `IMAGE_TAG`
  from CI was rejected: Dokploy stores the environment as one string with
  the secrets, so CI would have to read and rewrite them; committing image
  digests to the compose file was rejected as more machinery than needed.
  Tradeoffs: Dokploy shows `:production`, not the version (the last
  successful release or rollback run says which), and a compose change on
  `main` after the tag deploys with older images; requiring the tag to be on
  `main` narrows that window.
- **Deploy call.** CI calls the Dokploy API (`POST /api/compose.deploy`)
  once, with the key of a Dokploy member limited to the `investflow`
  project, and does not wait: Dokploy queues the deploy, and its outcome is
  in Dokploy's logs. Autodeploy stays off. The deploy webhook cannot replace
  the API: it refuses while autodeploy is off and, with it on, accepts only
  requests shaped like GitHub push events.
- **Forward-only migrations.** A rollback runs the older images against the
  current schema, so a version can be rolled back to only if it works with
  every migration released after it.

## AWS

- **Stack.** `InvestflowMessagingStack` (AWS CDK in TypeScript, Nx project
  `infra-aws` in [`infra/aws`](../../infra/aws)) is deployed by hand; CI holds
  no AWS credentials. What it creates, and how its spec keeps it identical to
  local provisioning, is in "Production provisioning" in
  [Messaging Transport](./messaging.md).
- **Environments.** The CDK context `environment` picks the stack, and
  defaults to `production`: `InvestflowMessagingStack`, with the names it was
  first deployed with, termination protection, and the API user's
  `aws:SourceIp` condition. Any other name, such as `-c environment=homolog`
  (decided 2026-11-21, for the
  [fault injection experiments](../implementation/planned/fault-injection-experiments.md)),
  synthesizes `InvestflowMessagingStack-homolog`, a copy in the same account
  whose resource names all end in `-homolog` (before `.fifo` on FIFO
  queues). The copy has no termination protection, so it can be destroyed,
  and no source IP condition, since it serves a machine without a fixed
  address. Pass the context to every target:
  `pnpm nx run infra-aws:diff -- -c environment=homolog`.
- **Alarm address.** The dead-letter alarms email the address in the
  `AlarmEmail` stack parameter, kept out of the repository and the template.
  The first deploy of each stack passes it
  (`pnpm nx run infra-aws:deploy -- --parameters AlarmEmail=<address>`), and
  later deploys reuse the stored value. AWS emails a confirmation link first;
  until it is clicked, no alarm reaches the address.
- **Credentials.** The API authenticates as the IAM user `investflow-api`
  with an access key stored only in Dokploy, created by hand so the secret
  never enters CloudFormation. Its policy works only from the VPS's public
  IPv4 (`aws:SourceIp`), so a leaked key is useless elsewhere; the VPS
  reaches AWS over IPv4 only (checked 2026-10-31). IAM Roles Anywhere would
  replace the key with one-hour credentials from a certificate, at the cost
  of a CA, a credential helper in the image, and certificate renewal (see
  [Production Hardening](../implementation/planned/production-hardening.md)).
- **The Nx CDK targets drop the Floci settings** (`AWS_ENDPOINT_URL`, the
  test key pair, `AWS_REGION`) that Nx loads from `.env` into every task;
  otherwise CDK would ask Floci for the account and fail.
