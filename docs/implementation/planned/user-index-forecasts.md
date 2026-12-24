# User Index Forecasts

> **Status: agreed 2026-12-24, not started.** Steps 2 and 3 of [Version 2.0.0](./version-2.md).
> Delete this file once both pull requests ship.

A user writes what they expect of an index ("Minha previsão"); the published values come from the app.

## Why

A user's curve mixes a fact, what the index was, with an opinion, what it will be. To say "the CDI falls to
9%" the user must also supply the past, a duplicate of a system curve never gets new published
values, and an invented past makes comparisons look valid.

## Rules

- **Facts win.** A published value replaces the forecast of its date.
- **The opinion stays.** When a published value contradicts the forecast, only its date changes: the forecast still
  holds for the days after it. On the market's forecast a published rate holds until the next change
  expected, but a user's forecast is not renewed every month, and that rule would erase one with a single step.
- **A user's forecast never follows Focus.** Only the system curves are updated by the surveys.
- **The last value is held** after the forecast's last step.
- **No invented past.** Speculating on what already happened adds nothing.
- **A forecast in use cannot be deleted.** Only listed simulations block it: the user
  could not find the others (see [Unlisted Simulations](./unlisted-simulations.md)).
- A forecast is private to its user, and its index never changes.

## Model

| Product language           | Type                           | Stored                                                    |
| -------------------------- | ------------------------------ | --------------------------------------------------------- |
| Curva do índice            | `Curve`                        | Published intervals and the Focus forecast; one per index |
| Minha previsão             | `UserIndexForecast`, aggregate | Owner, index, name, steps, and its two revisions          |
| Mudança prevista           | `ForecastStep`, value object   | Start date and value                                      |
| Valores que um cálculo usa | `IndexValuePath`, value object | Nothing: built for each calculation                       |

- **Steps, not intervals:** "from this date, this value". Without end dates there are no gaps or overlaps to check.
- **The value of a date** is the published one up to the last published date; then that of the last step
  starting on or before the date; and the last published value when no step has started.
- **`IndexValuePathBuilder`**, a domain service because it reads two aggregates, follows the market or a user's
  forecast. `InvestmentScenario` and the calculator read the path instead of the `Curve`.
- **`Simulation` stores only an optional forecast.** The offer fixes the index, and no forecast means the market.
- "Scenario" was rejected as the name: `InvestmentScenario` already means something else.

### Input fingerprint

- Following the market: the curve's `valuesRevision`, as today.
- On a user's forecast: the forecast's `valuesRevision` and the last published date, capped at the maturity. Published
  values are never edited, so the date identifies them. A Focus survey does not make these
  results outdated, and a matured investment is not calculated again every day.

### Events

All go to the `simulation-recalculations` queue. Its rule changes, so the AWS stack is deployed before the release.

| Event                                 | Raised when                                               | Recalculates                                              |
| ------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| `CurveValuesChanged` (exists)         | Focus or a published value changes what the curve assumed | Simulations following the market                          |
| `CurvePublishedValuesApplied` (new)   | A curve takes new published values, even as expected      | Simulations on users' forecasts of the index, not matured |
| `UserIndexForecastStepsChanged` (new) | A user changes the steps                                  | Simulations on that forecast                              |

Renaming or deleting a forecast raises nothing at first, since no simulation can be using a deleted one.
Unlisted simulations change that for the deletion.

The first two never reach the same simulation. The second exists because a value the market expected raises
nothing today, and may still contradict a user's forecast. It recalculates those simulations every business day
for the CDI and the SELIC (see [Fan-out at Scale](./fan-out-at-scale.md)).

## First pull request: `feat`

Forecasts work end to end beside today's curves. Its migration only adds.

- **API:** list, read, create, edit, and delete forecasts; a simulation accepts one.
- **Web:** "Minhas previsões", with an editor that starts from the Focus values. The simulation form's "Previsão" is
  "Do mercado" by default, or one of the user's. A result says which forecast it rests on, and from which date.
- **MCP:** tools to manage forecasts; the simulation tools accept one.
- Until the second one, a simulation on a user's forecast also keeps the system curve's id.

## Second pull request: `feat!`

"Curvas" becomes "Índices", read-only. Creating, editing, duplicating, and deleting curves goes away from the API, the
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
