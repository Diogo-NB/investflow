# Post-migration Scripts

> **Status: next, not started (design agreed 2026-12-24).** First step of
> [Version 2.0.0](./version-2.md). Delete this file once it ships.

Data changes that need the app's code run in the deploy, once, and are versioned like the SQL migrations.

## Why

A SQL migration cannot use the domain or record events, and only the outbox writes `outbox_events`.
Today such a change would be a command someone has to remember to run after the deploy.
Keeping schema changes in SQL and data changes in code, both tracked and run by the deploy, is a common
practice (Rails' `data_migrate`, for example).

## Which one to use

| Change                                                  | Where                             |
| ------------------------------------------------------- | --------------------------------- |
| Moving rows between tables or columns, or dropping them | SQL migration, in one transaction |
| Work that needs use cases, domain rules, or events      | Post-migration script             |

Scripts run after **all** the SQL migrations, so a script never sees a column the same release drops.

## Decided

- **One TypeScript file per script**, named by its timestamp and what it does. They run in that order.
- **A table records the ones that ran.** A script and its record commit in one unit of work, so it
  runs once or not at all.
- **They run in `investflow-migrate`**, after `prisma migrate deploy` and before the API starts. A
  failure stops the deploy, as a failed migration does. No new service.
- **They go through use cases** and record events normally. The host publishes nothing: the API's
  poller does once it starts, as with the importer.
- **They are short.** Heavy work is requested by events and done by the consumers, not in the script.
- **They are deleted once production has run them.** A SQL migration never changes, but a script uses the
  current code and would break as it evolves. Its record stays. A database older than the release that
  had a script must go through that release first.
- **The same command runs them locally:** in `pnpm db:migrate` and `pnpm db:setup`, and before the integration tests.

## Rollback

Dokploy reads the compose file from `main` even when it deploys an older version, whose image has no
scripts. The step must skip them when the image has none, or no rollback would start.

If a script fails after its release's SQL migrations succeeded, those stay applied. Fix the script and
deploy again, or roll back if the older version works with the new schema.

## To settle in its design

Where the scripts and their runner live, and the names of the table and the command.

## Done when

- A script runs once in a deploy, and not again in the next one.
- A failing script records nothing and keeps the API from starting.
- A rollback to a version without scripts starts.
- `deployment.md`, the runbook, and the infrastructure skill describe them, and this file is deleted.
