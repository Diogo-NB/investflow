# Current State

What is built today, per area, and where it still differs from the target
model. Pending features are in [planned/](./planned/); update
this file in the same change that ships or changes a built behavior.

## Built

- **Production:** runs at `https://investflow.diogo-nb.com.br` since
  `v0.1.0` (2026-10-31): the API, its migrations, the web app, and the MCP server as one
  Dokploy compose service on the shared VPS, released through pull
  requests and Release Please with GitHub Actions, with EventBridge and SQS on AWS provisioned by
  CDK. How and why is in
  [Production Deployment](../architecture/deployment.md); follow-ups are in
  [Production Hardening](./planned/production-hardening.md).
- **Post-migration scripts:** the deploy runs data changes that need the app's code, once
  each, after the SQL migrations. The first one, not released, calculates again every simulation on the market, whose results
  now record the values they read. How they work is in
  [Production Deployment](../architecture/deployment.md#post-migration-scripts).
- **Configuration:** each backend capability declares its environment
  variables in a zod schema, checked when the host starts; providers get
  typed config objects. How it works is in
  [Environment Configuration](../architecture/project-structure.md#environment-configuration).
- **MCP server:** `apps/mcp` lets an AI assistant sign in, manage and
  compare simulations, also with their own terms, manage offers, curves, index forecasts, and
  investment plans, and read the latest published CDI and Selic. In production since
  `v1.0.0` (2026-12-22), used from Claude on the web and on mobile. How and
  why is in [MCP Server](../architecture/mcp-server.md).
- **Messaging:** runs end to end on EventBridge and SQS FIFO queues, emulated
  locally by Floci. Events are recorded in the unit of work, written to the
  outbox before commit, published right after commit by the relay, and
  retried by a poller that several instances can run; publishing pauses
  during broker outages. On a quiet day the poller backs off to one claim a
  minute and retention runs every 6 hours, both tunable through `OUTBOX_*`
  variables. The API binds the simulation calculation,
  dead-letter, and recalculation consumers. Each step logs at a level set by
  `LOG_LEVEL`; `debug` traces every event by ID. `pnpm bench:outbox`
  measures publishing latency. How it works, with its limits and timings, is in
  [Messaging Transport](../architecture/messaging.md); every event is in the
  [Event Catalog](../architecture/event-flow.md#event-catalog).
- **Curves:** independent, revisioned `Curve` aggregates with owners; `null`
  is the system. Alternatives of an index ("CDI base", "CDI otimista") are
  separate curves, and screens group them by index and origin; no grouping
  is stored. The API under `investment-simulator/curves` lists, reads,
  creates, edits (revision check, `409` on mismatch), duplicates, and deletes
  curves, always as the authenticated user. Every change writes an
  identifier-only event to the outbox. The seed creates the system curves
  through the same use case with the system actor. A curve has no missing
  business days (or months, for IPCA) between its first and last intervals;
  the domain rejects a gap with `CURVE_INTERVAL_GAP`. After the last
  interval's end its value holds onwards, so coverage can be missing only
  before the first start; the screens say so and the chart dashes the held
  stretch. The `/curvas` screens
  list (filtered by index, with coverage), show (with a chart), create
  (optionally copying a base curve's intervals), edit, duplicate, and delete
  curves; intervals are typed in a row table kept contiguous, with
  business-day pickers and months for IPCA, and a curve's page lists the
  user's simulations that use it. A simulation missing curve values links to
  its curve.
- **Index forecasts** (2026-12-24, not released)**:** an `IndexForecast` holds what is expected of the CDI, the SELIC, or the
  IPCA after its published values, as dated steps. The market's, one per index, takes the Focus surveys and is read-only; a user's
  has up to 120 steps and is private to them. The API under
  `investment-simulator/index-forecasts` lists and reads both, creates, edits (revision check, `409` on mismatch), and
  deletes the user's, and refuses to delete one in use. A simulation follows one forecast, the market's unless the user chooses
  another, or a user's curve. It reads the published values, then the steps that still count (`IndexValuesUsed`), and
  is recalculated only when the forecast's values change: its steps, or a published value it did not expect. The published curve's page lists the user's forecasts of its index, and
  `/previsoes` creates, shows, and edits them, starting from the Focus values
  ([screens/index-forecasts.md](../product/screens/index-forecasts.md)). Users' curves still work beside
  them; converting them is the second pull request of
  [User Index Forecasts](./planned/user-index-forecasts.md).
- **Offers:** independent, revisioned `Offer` aggregates on the same model as
  curves: title type (fixed), optional issuer, remuneration and rate,
  maturity, liquidity, and an optional name, with an owner (`null` is the
  system). The terms identify an offer, so screens lead with the title type
  and remuneration ("CDB 110% do CDI") and add the issuer and name; system
  offers have no name, and lists order offers by title type, origin,
  remuneration kind, rate (highest first), and maturity. Variants from one
  issuer are separate offers, and screens group them by title type and
  origin; no grouping is stored. The API under `investment-simulator/offers`
  lists (paginated, `q` matching name or issuer, `titleType`, `origin`),
  reads, creates, edits (revision check, `409` on mismatch), duplicates, and
  deletes offers as the authenticated user, and every change writes an
  identifier-only event to the outbox. The seed creates the system offers
  through the use case. The `/ofertas` screens list, search, show, create,
  edit, duplicate, and delete offers; an offer's page lists the user's
  simulations that use it, and its delete dialog and editor state how many.
- **Simulations:** reference a visible offer and, for indexed remuneration, the values of
  its index (the market's when none is chosen, a user's forecast, or a curve), plus the principal and investment date; all are
  editable and the simulation has its own revision (`PATCH` with the revision,
  `409` on mismatch). The workspace's terms are always editable: terms that
  differ from the chosen offer are saved first as the simulation's own
  (`POST /offers/simulation-scoped`, a `SIMULATION`-scoped offer with its
  base) and edited in place afterwards (`PATCH /offers/:id`), then the
  simulation is saved. Own terms offer "Voltar à oferta", "Aplicar à oferta",
  and "Salvar como oferta" (`POST /offers/:id/move-to-catalog`, with an
  optional name); Ofertas, the
  offer pickers, and `GET /offers/:id` read the `CATALOG` scope only, and a
  simulation-scoped offer is accepted for one simulation only. "Duplicar"
  opens a new simulation with the same choices, own terms based on the same
  offer. CDB, LCI, and LCA
  with a fixed rate, a percentage of the CDI or the effective SELIC, or the CDI, the
  effective SELIC, or the IPCA plus a rate, on the 252 business-day
  convention, with IOF and income tax: LCI and LCA are exempt when invested
  through 2026-12-31 and pay 5% from 2027. A rate over an index can be zero or
  negative.
- **Tesouro Direto:** the title type `TREASURY_BOND` covers the bonds without
  semiannual interest. The remuneration says which: `PREFIXED` (Tesouro Prefixado),
  `SELIC_PLUS` (Tesouro Selic), or `IPCA_PLUS` (Tesouro IPCA+). `TITLE_TYPE_RULES`
  holds what an offer of it accepts (remuneration, day of maturity, daily redemption,
  one issuer) and its custody fee, and `GET simulation-options` answers it to the
  forms and the MCP tools. A bond that matures on a weekend or
  holiday is paid on the next business day (`term.paymentDate`). The fee is stored in
  `simulation_result.custody_fee`, zero for the other titles, and summed in a plan's
  totals. The rules nobody confirmed are in the
  [PRD](../product/investment-simulator-prd.md#suposições-não-confirmadas). After a rollback
  to `v1.2.0` or earlier, which cannot read a bond, the simulation and plan screens fail
  for whoever has one, and for everybody if a system offer is a bond; an offer with a zero
  or negative rate over an index is listed but cannot be simulated. Other users and
  titles work, and returning to the newer version recovers everything.
- **Asynchronous calculation:** saving validates every rule except curve
  coverage on the request's fields, stores the calculation `PENDING` with its
  cause in `simulation_calculation`, and raises `SimulationCreated` or
  `SimulationEdited`; `PATCH` answers the new revision. The
  `simulation-calculations` consumer calculates through
  `SimulationCalculationService` and records `CALCULATED` or `INVALID` (an
  uncovered period, a deleted offer, curve, or forecast) with a write conditional on the
  simulation revision, discarding stale outcomes. Its dead-letter consumer
  records `FAILED` unless the outcome is current for the premises, also
  after a premise recalculation, and
  `POST simulations/:id/recalculate` ("Tentar novamente") queues it again
  with `SimulationCalculationRequested`. The consumer handles all three
  events.
- **Results:** one current result per simulation, recording the input
  fingerprint of what it was calculated from (the revision of the simulation, of the
  offer's terms, and of the values of the forecast or curve, and the methodology version, which for LCI and LCA
  depends on the investment date). Reads flag it "Desatualizado" when
  the current fingerprint differs, including a deleted offer, curve, or
  forecast: the workspace and the list read `SimulationResultValidity` through
  `SimulationResultValidityReader` and answer its `isSettled`; saving queues a calculation from the current premises. The workspace
  polls every 3 seconds and shows the status and its cause ("Calculando",
  "Atualizado", "Requer ação" with the reason, "Falha técnica" with "Tentar
  novamente") over the last result, the summary, the tax explanation dialog,
  and the balance evolution chart with its months; the list tags rows that
  are not up to date.
- **Return rates and remaining term:** a result is an `InvestmentProjection`
  with a term (business and calendar days) and a gross and a net
  `MaturityOutcome`, each with its final balance, earnings, and rate of return
  per year (over 252 business days), per month (the equivalent constant
  rate), and for the period, all derived from the balances and taxes.
  `simulation_result` also stores the rates and business days as a read model
  for sorting and aggregation. The workspace query returns the result in the
  same shape (term, gross, net, taxes), the curve with its `lastIntervalEnd`
  (its last declared date) and the values the result assumes after it, or the user's forecast with the
  first date it decides, when a price
  index corrects the balance, and the remaining
  term (phase,
  calendar days, and their years, months, and days) computed at read time
  from `Clock.today()` and the current dates, in any status. The results panel shows the term above the status, the net annual
  return beside the net value, and the "Rentabilidade" table with its
  explanation dialog; LCI and LCA show one "Líquida e bruta" column.
  `GET simulations` returns each row's net annual return and accepts
  `sort=netAnnualReturn` (descending, simulations without a result last, then
  newest first); `/simulacoes` shows the column and sorts with "Ordenar por",
  kept in the URL.
- **Simulation list filters:** `GET simulations` filters the owner's
  simulations by `q` (part of the offer's name or issuer, ignoring case,
  up to 100 characters), `offerId`, `curveId`, `forecastId`, `investmentPlanId` (the live members
  of a live plan), `titleType`, `remunerationKind`, and
  `calculationStatus`, combined with AND; there is no index filter because
  the remuneration kind fixes the index. `/simulacoes` filters with the same
  URL parameters, carried to a simulation and back; the investment plan's
  "Adicionar simulações" dialog reuses the filter bar with the filters held
  in memory, and the offer, curve, and forecast
  screens count affected simulations from the `offerId`, `curveId`, and `forecastId`
  filters' totals.

- **Simulation comparison:** `GET simulation-comparisons?ids=a,b` reads 2 to 6
  of the owner's simulations in the requested order, each in the workspace's
  shape, and answers `404` when any is missing. `BuildSimulationComparisonUseCase`
  reads them through `ComparedSimulationReader` as `ComparedSimulation`s,
  which say whether their result is current and settled (calculated from the
  current premises with nothing queued), and builds the
  `SimulationComparison` value object, which ranks them by the net annual
  return of their last successful result, current or not: position, leader,
  and the gap to the leader in rate and, when every ranked result has the
  same principal, investment date, and payment date (`areAmountsComparable`), in money; `isSettled`
  says whether every simulation is settled, and each simulation carries its
  own `isSettled`. Nothing is stored. `/simulacoes` selects simulations with
  checkboxes kept in the `comparar` URL parameter and a sticky bar, the
  workspace adds one with "Comparar com…", and `/simulacoes/comparar?ids=…`
  shows a verdict, a table on desktop and ranked cards below 1024px, removes
  and adds simulations, and polls while any is calculating.
- **Investment plans:** a revisioned `InvestmentPlan` aggregate with an
  owner, a name, an optional description, a soft delete, and up to 50
  simulation ids, stored in `investment_plan` and
  `investment_plan_simulation`. Every change raises the revision and is
  saved with a write conditional on it, so concurrent adds conflict (`409`)
  instead of passing the limit. Members whose simulation was deleted are
  never loaded: they leave the plan and free their slot without a write. The
  API under `investment-simulator/investment-plans` lists (by name,
  paginated, optionally the plans of a `simulationId`), reads, creates
  (optionally with its simulations, saved together or not at all),
  edits the name and description (revision check, `409` on mismatch),
  deletes, adds simulations (`POST …/simulations`, 1 to 50 of the owner's
  live simulations, safe to repeat; another owner's or a deleted one is
  `404`), and removes one (`DELETE …/simulations/:simulationId`, safe to
  repeat). Only the plan changes; `SimulationRepository.findIdsOwnedBy` checks
  the simulations. Reads return the member count, the free slots, and the
  status derived by `InvestmentPlanStatus`, in the list as well as the
  details. The details also return `totals` (null without any result),
  computed at read time by `InvestmentPlanTotalsCalculator` from each live
  member's last successful result, current or not, and its offer's current
  redemption type: the summed principal, IOF, income tax, custody fee, net
  amount, and net earnings, the period, the maturity schedule by month, the principal
  split by liquidity, how many members were left out without a result, and
  whether the totals are provisional. Both are built in the application
  (`BuildInvestmentPlanStatusesUseCase`, `BuildInvestmentPlanTotalsUseCase`)
  from `InvestmentPlanMember`s read through the `InvestmentPlanMemberReader`
  port; the query handlers read only the plan and serialize (see "Domain
  Concepts on a Screen Read" in
  [queries.md](../architecture/queries.md)). No events. The `/planos` screens list, create, edit, delete,
  and show plans with their members and totals
  ([screens/investment-plans.md](../product/screens/investment-plans.md)). The
  simulation screens link to plans too: the workspace's "Planos" line names
  the simulation's plans and adds it to another one, its delete dialog says
  how many plans it leaves, and a simulation created from a plan's "Nova
  simulação" is offered to that plan in a toast
  ([screens/simulations.md](../product/screens/simulations.md)).
- **Home:** `/` greets the user and shows the context's home: creation and
  comparison actions, the count of simulations requiring action, the best
  net annual return, the 5 most recent simulations with comparison
  selection, and the first plans
  ([screens/app-shell.md](../product/screens/app-shell.md)). It reads the
  existing simulation and plan lists, four requests in all; a single
  overview query is in [Home Overview Query](./planned/home-overview-query.md).

- **Market data.** The `libs/market-data` context stores what the Banco Central
  publishes for the CDI and the effective SELIC, from 2026-10-31 onwards, and
  for the IPCA (SGS 433, monthly), from 2023-01, in `PublishedIndexSeries`, one
  aggregate per index and year.
  `apps/index-values-importer`, run by one Dokploy schedule job per index, stores new values
  and records `PublishedIndexValuesImported`; a consumer in the API applies them
  to the system curves named `CDI`, `SELIC`, and `IPCA`. The values of the first
  two up to 2026-10-30 came from a one-off load, run once and since removed. A
  migration creates the IPCA's with January 2023, and the import brings the rest, one year per run (`--end-date`). See the
  [runbook](../../infra/dokploy/README.md) and "Published index values" in
  [Messaging Transport](../architecture/messaging.md).
  Once a month, the importer's second command stores the latest Focus survey
  of the IPCA and that of the target SELIC (`IndexForecastSurvey`) and records
  `IndexForecastSurveyImported`; the same consumer applies the first to the market's forecast of the IPCA
  and the second to that of the SELIC. The CDI's takes the survey the SELIC's took, through
  `IndexForecastSurveyApplied`. The published curve's page shows it, and so do the MCP forecast tools.
  It also stores the target SELIC (SGS 432) from its first production run
  onwards, with no earlier history; its published values feed no curve. The dollar's closing
  PTAX sell rate (`USD_PTAX_SELL`, SGS 1, in reais) is stored the same way, from
  2024-01-02, where the system curves start.
  `GET /market-data/published-index-values/latest` returns each index's latest
  value, its unit, and its change from the value published before it, read by the home's strip, the rate hint of the offer and
  simulation forms, and the MCP tool `get_latest_index_values`.
  `GET /market-data/published-index-values` pages one index's stored values
  between two dates, for the MCP tool `list_index_values`.

## Differs From the Target Model

- Curve screens do not show the Banco Central as the source
  ([Curve Values Source Label](./planned/curve-values-source-label.md)).
