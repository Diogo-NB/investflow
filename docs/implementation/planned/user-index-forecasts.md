# User Index Forecasts

> **Status: agreed 2026-12-24. The first pull request is built, not released; the second is not started.** Steps 2 and 3 of
> [Version 2.0.0](./version-2.md). Delete this file once both ship.

A user writes what they expect of an index ("Minha previsão"); the published values come from the app.

## Why

A user's curve mixes a fact, what the index was, with an opinion, what it will be. To say "the CDI falls to
9%" the user must also supply the past, a duplicate of a system curve never gets new published
values, and an invented past makes comparisons look valid.

## First pull request: `feat`, built

Forecasts work end to end beside today's curves. What it built is described where it belongs:

- The rules, in "Previsão do Usuário" in [the curve specification](../../product/index-value-curves.md#previsão-do-usuário).
- The model, the input fingerprint, and what recalculates, in [Recalculation](../../architecture/recalculation.md), and
  the events, in the [Event Catalog](../../architecture/event-flow.md#event-catalog).
- The screens, in [Telas de Previsões](../../product/screens/user-index-forecasts.md).

What the second one builds on:

- A simulation on a user's forecast also stores the system curve's id. It is where the published values come from until
  there is one curve per index.
- The web app and the assistant already offer the market first, then forecasts, and list the user's curves last.
- Forecasts have no description. Converting a curve drops its own.
- At most 120 steps, checked when saving. A converted curve with more keeps them until its steps are edited.
- "Scenario" was rejected as the name: `InvestmentScenario` already means something else.

## Second pull request: `feat!`

"Curvas" becomes "Índices", read-only. The routes of the forecasts, under `/previsoes`, do not move. Creating, editing, duplicating, and deleting curves goes away from the API, the
web app, and the MCP server, with `CurveCreated`, `CurveDetailsChanged`, and `CurveDeleted`.

One SQL migration, in one transaction:

1. Stop, saying why, unless there is exactly one live system curve named `CDI`, `SELIC`, and `IPCA`, and no simulation
   uses another system curve.
2. Turn each user's curve, deleted ones included, into a forecast with the same id, owner, name, and deletion. Its
   steps are the last interval starting on or before the last published date, and every later one.
3. Point its simulations at the forecast.
4. Check that every curve and simulation was converted, or change nothing.
5. Delete the users' curves, and drop `simulation.curve_id` and the columns only they needed. One
   curve per index becomes a constraint.

A [post-migration script](../../architecture/deployment.md#post-migration-scripts) then requests the calculation of every simulation on a user's
forecast, through the normal use case.

| A user's curve that                  | Becomes                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| Covers past and future               | Its future                                                         |
| Ends before the last published date  | Its last value, held onwards, as it already is                     |
| Starts after the last published date | The same values, with the last published one held until they start |

A simulation that relied on an invented past gets a different result. This was accepted.

### Before converting

A simulation can start before the published history and calculate today only because the user typed the past. It would stop
calculating. This read-only query finds them in `before_published`:

```sql
WITH published AS (
  SELECT c.index, min(i.start_date) AS first_day, max(i.end_date) AS last_day
  FROM curve c JOIN curve_interval i ON i.curve_id = c.id
  WHERE c.owner_id IS NULL AND c.deleted_at IS NULL AND c.name = c.index::text
  GROUP BY c.index
), own AS (
  SELECT c.id, c.index, min(i.start_date) AS first_day, max(i.end_date) AS last_day
  FROM curve c JOIN curve_interval i ON i.curve_id = c.id
  WHERE c.owner_id IS NOT NULL AND c.deleted_at IS NULL
  GROUP BY c.id
)
SELECT o.index, p.first_day AS published_from, p.last_day AS published_to,
  count(DISTINCT o.id) AS user_curves,
  count(DISTINCT o.id) FILTER (WHERE o.last_day <= p.last_day) AS only_past,
  count(DISTINCT o.id) FILTER (WHERE o.first_day > p.last_day + 1) AS starts_after_published,
  count(s.id) AS simulations,
  count(s.id) FILTER (WHERE s.investment_date < p.first_day) AS before_published
FROM own o JOIN published p ON p.index = o.index
LEFT JOIN simulation s ON s.curve_id = o.id AND s.deleted_at IS NULL
GROUP BY 1, 2, 3;
```

If any is above zero, older published values are imported first, in a pull request of its own: today a curve cannot take values
before its start.

## Out of scope

Forecasts relative to the market ("Focus + 1 ponto"), sharing them, and changing the past.

## Done when

- A simulation follows the market or a user's forecast on the web and through the assistant, and says which.
- A published value that contradicts a forecast changes only its date, and the simulations on it are recalculated.
- Every user's curve was converted, and no simulation refers to a curve.
- The PRD, the curve specification, the screen files, Recalculation, the Event Catalog, Messaging Transport,
  the MCP server doc, the runbook, and Current State describe it.
  [Curve Values Source Label](./curve-values-source-label.md) is settled by "Índices", and both files are deleted.
