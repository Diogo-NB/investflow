# Version 2.0.0

> **Status: agreed 2026-12-24; items 1–4 are built and unreleased.** What the version contains, its order, and
> what holds across its features. Each feature's file owns its design. Delete this file once
> the version is released.

Users stop building whole curves: the app supplies what an index was, and they write only what they
expect it to be. That removes the curves users have today, and production starts again from an empty database, so it is a
breaking change (`feat!`).

## Contents, in order

1. [Post-migration scripts](../../architecture/deployment.md#post-migration-scripts), built: the deploy runs data changes that need the app's code.
2. Index forecasts, built: one [forecast](../../product/index-values.md#previsão) for the market and for users.
3. The end of the users' curves (`feat!`), built: users write forecasts instead, and "Curvas" became "Índices".
4. [Simulation own terms](../../architecture/recalculation.md#model), built (`feat!`).
5. [Unlisted Simulations](./unlisted-simulations.md).
6. [Return Above Inflation](./return-above-inflation.md).

The order avoids building on what the version removes: 6 reads index values through
`IndexValuesUsed`, which 2 introduced, and 5 changes the same lists and tools as 2 and 3. Tesouro Direto and the market
forecast of the CDI and SELIC are already on `main` and unreleased.

**Moved out:**

- [Investment Plan Report](./investment-plan-report.md) (2026-12-24), to the backlog with no version.
- The value of an index in each calendar year (2026-12-26). The CDI and the SELIC are already yearly rates, so only the
  IPCA gained from it. It is a possible addition to
  [Return Above Inflation](./return-above-inflation.md#possible-later-addition), which needs the same calculation.

**Dropped:**

- Saved comparisons, a named set of alternatives. It needs an aggregate, screens, and
  tools of its own, and rules for simulations that expire or are deleted: more complexity than it is worth.
- The break-even rate, "what percentage of the CDI matches IPCA + 7.4%?" (2026-12-24). It is of no use to the user.

## Decisions for the whole version

- **One release, one step.** Production is small and is down while a release migrates, so old and
  new code never run together. Rejected: supporting both models across two releases.
- **Production is emptied, and nothing is converted (2026-12-25).** No offer, simulation, plan, curve, or stored index
  value survives; users do, in Keycloak. Production holds almost nothing, and the values are imported again. The migration
  that creates the index histories stops if the database still has data, so a forgotten wipe loses nothing. _Rejected:_
  turning each user's curve into a forecast, which was built first: the data is not worth its migration, the script that
  recalculated the simulations, or the queries that foresaw which results would change. The items not built yet convert
  nothing either.
- **No way back to 1.x** without the backup taken before the wipe, which loses what was saved since. Fix forward.
- **CI does not run migrations or integration tests.** Kept as a tradeoff, because of what they cost
  on every pull request (see [Production Hardening](./production-hardening.md)). What covers it:
  `pnpm check:integration` before each pull request, and the rehearsal below.
- **When to release is a decision of its own.** Release Please puts everything unreleased in one
  version, and the first `feat!` on `main` makes it 2.0.0.

## Release

The commands are in "Release 2.0.0" in the [runbook](../../../infra/dokploy/README.md#release-200); each feature adds its own
steps there when it lands. In short:

1. **Rehearse the complete version** locally: wipe a database with the schema and data of 1.2.0, then run the migrations
   on the empty database, the imports from the Banco Central, and the app, on the web and through MCP.
2. **Keep users out and stop the import jobs,** wait until no event is left, and back up the database.
3. **Deploy the AWS stack by hand.** The new events need routing, and an event no rule matches is
   lost with no error.
4. **Stop the old version, empty the database, and publish.** The deploy runs the migrations, then the scripts, then the
   app.
5. **Import the index values and the surveys,** one year per run where an index has several.
6. **Check** the histories, the forecasts, a simulation of each kind, and the queues. Then let the jobs and the users back
   in. Open tabs need a reload, and assistants must read the tools again.

## Done when

The version is in production with its checks done, and this file is deleted.
