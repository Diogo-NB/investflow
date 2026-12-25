# Version 2.0.0

> **Status: agreed 2026-12-24; the first two items are built, not released.** What the version contains, its order, and
> what holds across its features. Each feature's file owns its design. Delete this file once
> the version is released.

Users stop building whole curves: the app supplies what an index was, and they write only what they
expect it to be. That removes the curves users have today, so it is a breaking change (`feat!`).

## Contents, in order

1. [Post-migration scripts](../../architecture/deployment.md#post-migration-scripts), built: the deploy runs data changes that need the app's code.
2. [User Index Forecasts](./user-index-forecasts.md), first pull request, built: one forecast for the market and for users, beside the users' curves.
3. User Index Forecasts, second pull request (`feat!`): converts the users' curves and removes them.
4. [Curve Yearly Values](./curve-yearly-values.md).
5. [Simulation Own Terms](./simulation-own-terms.md), in a pull request of its own, before the next one, which builds on them.
6. [Unlisted Simulations](./unlisted-simulations.md).
7. [Return Above Inflation](./return-above-inflation.md).

The order avoids building on what the version removes: 4 and 7 read index values through
`IndexValuesUsed`, which 2 introduced, and 6 changes the same lists and tools as 2 and 3. Tesouro Direto and the market
forecast of the CDI and SELIC curves are already on `main` and unreleased.

**Moved out (2026-12-24):** [Investment Plan Report](./investment-plan-report.md), to the backlog with no version, and the
`OfferTerms` refactor, postponed with [Payments Before Maturity](./payments-and-credit-titles.md#terms-with-one-owner).

**Dropped:**

- Saved comparisons, a named set of alternatives. It needs an aggregate, screens, and
  tools of its own, and rules for simulations that expire or are deleted: more complexity than it is worth.
- The break-even rate, "what percentage of the CDI matches IPCA + 7.4%?" (2026-12-24). It is of no use to the user.

## Decisions for the whole version

- **One release, one step.** Production is small and is down while a release migrates, so old and
  new code never run together. Rejected: supporting both models across two releases.
- **No way back to 1.x** after the users' curves are converted. Fix forward, or restore the backup
  and lose what was saved since.
- **CI does not run migrations or integration tests.** Kept as a tradeoff, because of what they cost
  on every pull request (see [Production Hardening](./production-hardening.md)). What covers it:
  `pnpm check:integration` before each pull request, and the rehearsal below.
- **When to release is a decision of its own.** Release Please puts everything unreleased in one
  version, and the first `feat!` on `main` makes it 2.0.0.

## Release

The runbook gets the exact commands when each feature lands. In this order:

1. **Check production** with the read-only query in
   [User Index Forecasts](./user-index-forecasts.md#before-converting). It may add an import of older index values.
2. **Rehearse the complete version** on a restored copy of the production database: migrations,
   post-migration scripts, and the app. Compare the counts and the result of each converted simulation
   before and after, and explain every difference.
3. **Deploy the AWS stack by hand.** The new events need routing, and an event no rule matches is
   lost with no error.
4. **Back up the database** just before publishing, and check that the file is not empty.
5. **Publish.** The deploy runs the migrations, then the scripts, then the app.
6. **Check** that every converted forecast is there, no simulation is left waiting, and the
   dead-letter queues are empty. Open tabs need a reload, and assistants must read the tools again.
7. **Follow "Import the CDI and SELIC forecast"** in the [runbook](../../../infra/dokploy/README.md).

## Done when

The version is in production with its checks done, and this file is deleted.
