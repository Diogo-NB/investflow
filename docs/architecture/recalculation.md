# Mutable Premises And Asynchronous Recalculation

Decision dated 2026-10-11: offers and index curves, and since 2026-12-24
index forecasts, are deliberately mutable, simulations always reference them, and results are recalculated
asynchronously when anything they depend on changes. This replaces the
earlier immutable model (copied offer terms, immutable curves, and an
append-only calculation history kept for reproducibility). Product rules are in
`docs/product/investment-simulator-prd.md` and
`docs/product/index-value-curves.md`.

**Status:** partly implemented. Curves, offers, and forecasts are built on this model:
independent `Curve`, `Offer`, and `IndexForecast` aggregates with owners, revisions, and events
in the outbox. `Simulation` references an offer and, when indexed, a curve or a forecast, has its
own revision, and keeps one current `SimulationResult` recording the input
fingerprint of what it was calculated from (see "Input fingerprint");
terms a simulation changes become its own, a simulation-scoped offer saved
with its own request before the simulation, so each request changes one
aggregate (decided 2026-10-29; own terms 2026-10-31, see "Simulation-scoped
offers"). A simulation's own calculation is asynchronous: saving
validates, stores `PENDING`, and the `simulation-calculations` consumer
calculates; a dead-letter consumer records `FAILED`. Offer and curve changes
recalculate the simulations that use them (built 2026-10-26), and so do changes to a forecast
(built 2026-12-24). The design
below was settled on 2026-10-12 and revised on 2026-10-26.

## Model

- A curve is a single aggregate: its index (fixed, and through it the value
  convention), editable name, description, and intervals, its owner, and a
  `revision`. Alternatives of one index are separate curves; screens group
  curves by index and origin, and no grouping is stored (decision 2026-10-11).
  Duplicating copies a curve's content into a new private curve, with no link
  back to its source.
- What is expected of an index is an `IndexForecast` (decided 2026-12-24), an aggregate apart from
  the curve: its index (fixed), a name, and steps, each a start date and
  the value from then on. A user owns their own; the market's has no owner, one per index, and takes the Focus surveys. The
  curve of an index the system maintains holds only published values. The rules are in "Previsão" in
  [the curve specification](../product/index-value-curves.md#previsão).
  - The market's forecast always exists, without steps before its first survey, so a simulation can always
    refer to it and the first survey is an ordinary change. Its steps stay as surveyed: publishing a value never changes
    them.
  - `IndexValuesUsed` is the values a calculation reads: published ones, then expected ones, the last
    held onwards. It is built for each calculation and never stored, by
    `IndexValuesUsedBuilder`, a domain service because it reads two aggregates.
    `IndexValueConvention.expectedAfter()` is the one rule that says which steps still count, for the market and for users.
    The scenario and the calculator read the result and know neither aggregate.
  - _Rejected:_ a forecast that copies the published values, which is the user's curve again; a kind
    of `Curve`, which would carry intervals and coverage rules it never needs; and the market's forecast inside
    `Curve`, as it was before, which needed a second reading rule and a second path to recalculate.
  - A forecast in use is not deleted (`INDEX_FORECAST_IN_USE`). No lock guards the check: a
    simulation saved on it at the same instant is calculated, finds it deleted, and becomes
    `INVALID` with `INDEX_FORECAST_NOT_FOUND`.
- An offer follows the same single-aggregate model: its title type (fixed,
  and through it the methodology and taxation), editable name, optional
  issuer, remuneration and rate, maturity, and liquidity, its owner, and a
  `revision`. Variants from one issuer are separate offers; screens group
  offers by title type and origin, and no grouping is stored (decision
  2026-10-11). Editing an offer recalculates only the simulations that use
  it. Duplicating copies an offer's terms into a new private offer, with no
  link back to its source, in the same scope.
- **Simulation-scoped offers (decided 2026-10-31).** A simulation's own terms
  are an `Offer` in the `SIMULATION` scope (`EOfferScope`), so terms are still
  modeled, validated, and calculated in one place and simulations still
  reference offers instead of copying terms. The `CATALOG` scope is what
  Ofertas and offer pickers list; a simulation-scoped offer is listed nowhere
  (`GET /offers/:id` answers 404), has a user owner, and records the catalog
  offer its terms came from (`basedOnOfferId`, null for terms typed from
  scratch). At most one live simulation uses it: `SimulationPremisesService`
  checks this on create and edit through `findIdsByOffer`; two concurrent
  requests could both pass, but only through calls the screen never makes on
  the caller's own offer, so no lock guards it. "Salvar como oferta" moves it
  to the catalog (`OfferMovedToCatalog`), clearing the base; "Voltar à
  oferta" and "Aplicar à oferta" point the simulation back at the base, the
  second after editing it. A simulation-scoped offer that no simulation uses
  any more is kept: it is invisible, and offers are soft deleted while
  simulations reference them, so a cleanup would free nothing.
- Ownership is the Keycloak `sub` (`AuthenticatedUser.userId`); `null` means
  system-owned. Users read their own content plus system content and change
  only their own. System content is written by seed and import processes
  through application use cases, never through HTTP. No application roles are
  needed.
- A simulation references one offer, the values of its index, and
  holds its investment (principal and investment date). Editing any of those
  increments the simulation's own `revision`. A reference to an offer,
  curve, or forecast that is not visible to the simulation's owner is treated as not
  found.
- **The market is what a request leaves out (decided 2026-12-24).** An indexed offer with neither a curve nor a
  forecast follows the market's forecast of its index, and the simulation stores that forecast's id. The published values come
  from the system curve of the forecast's index, so a simulation stores a forecast or a user's curve, never both, and a
  request with both ids is refused. One with the published curve's id is taken as the market, because that is what version 1.2.0's
  web app and assistants send.
- `revision` starts at 1 and increments on every persisted change: once per
  save, however many changes the aggregate received in between, so a revision
  always names one persisted state. A `Revision` (`@investflow/shared-domain`)
  tracks it by comparing the current revision with the one last read or
  saved. An aggregate that needs one passes `Revision.initial()` or
  `Revision.restore(n)` to `AggregateRoot` and calls
  `revisionTracker.increment()` from its behavior methods; the others keep
  `Revision.fixed()`, always 1. `AggregateRoot` exposes `revision`, and
  `BaseRepository.save()`
  calls `markPersisted()` so the next change takes a new revision. Commands
  that change an offer, a curve, or a simulation carry the revision the
  client edited (a forecast's too);
  a mismatch is a conflict, so concurrent edits (two tabs, a user and an
  import job) never overwrite each other silently. Repositories also update
  from the revision they read (`updateMany` on `id` and revision, 0 rows is
  the same conflict), so two concurrent transactions that both passed the
  check cannot both commit. Commands carry the actor (`string | null`, `null`
  for seed and import processes), and use cases report content the actor
  cannot see as not found and visible content they cannot change as
  `forbidden`.
- Every change to an offer or curve raises a past-tense domain
  event persisted through the transactional outbox (see
  `$investflow-eventing`). Events carry identifiers and what a consumer cannot read from
  current state, never revisions, so their size
  does not grow with the content. The one exception is a survey, whose medians another forecast applies. A
  forecast raises `IndexForecastValuesChanged` when the values read on it change, by its steps or by a publication, and nothing for
  its creation or name: nothing reacts to those, and no simulation can be using a deleted one.
- Events name what happened, never a generic "changed" (decided 2026-10-26):
  an offer raises `OfferTermsChanged` (maturity,
  remuneration), `OfferDetailsChanged` (name, issuer, liquidity), and
  `OfferDeleted`; a curve raises `CurveValuesChanged` (intervals),
  `CurveDetailsChanged` (name, description), and `CurveDeleted`. Only terms,
  values, and deletion affect a calculation. Liquidity joins the terms when
  early redemption is calculated.
- Offers, curves, and forecasts keep two counters (decided 2026-10-26, for forecasts
  2026-12-25): `revision`, raised by every change, guards concurrent edits (`409`);
  `termsRevision` on offers and `valuesRevision` on the others, raised only by
  changes that affect a calculation, are what results record. Renaming an
  offer or a forecast, or describing a curve, therefore leaves its simulations up to date.
- **A published value recalculates only what it contradicts (decided 2026-12-24, by the forecast itself since
  2026-12-25).** The system curve takes it and always raises `CurvePublishedValuesApplied`.
  `RequestForecastPublicationChecksUseCase` reads the ids of the forecasts of the index that a live simulation refers to
  (`IndexForecastRepository.findIdsInUseByIndex()`) and records one `IndexForecastPublicationCheckRequested` each.
  `CheckForecastAgainstPublicationUseCase` then loads one forecast and the curve, in a transaction of its own, and
  `IndexForecast.applyPublishedValues()` decides. When a value read is another, it raises both revisions and
  `IndexForecastValuesChanged`; otherwise nothing is saved.
  - A CDI or SELIC forecast is contradicted when the published rate is not the one it expected for that day, when a change it
    expected by then did not come, or when it has no change left and its last value is not the published rate. An IPCA
    forecast is contradicted when the month is not the one expected, or when months that repeat the last published value now
    repeat another.
  - **It compares since its values last changed.** `valuesRevisionPublishedThrough` is the last date published when
    `valuesRevision` last rose, by a publication, an edit, or a survey. The values read with the curve cut at that date and with the
    whole curve are compared from there on (`IndexValuePublication`). Days that went as expected compare equal, however many, and a
    contradicting value never changes, so it stays visible from an old date. The check of the next publication therefore
    also covers one that was lost, late, or repeated, and several days published at once are one comparison.
  - **The forecast is read before the curve**, in the check and in the calculation. A publication is committed before it raises
    the forecast's revision, so whoever reads the new revision also reads the new values. The other mix, the old revision with new
    values, is calculated again once.
  - An edit saved during a check makes the check's save conflict; the queue delivers it again, and it compares with the new steps.
    The other way around, the user gets the `409`.
  - A contradicting publication recalculates every simulation on the forecast, also those that matured before it. They
    get the same figures.
  - Between the publication and the check, results still look current. On the local stack, whose queues run one message at a
    time, the last forecast was checked about 50 ms after the publication with 4 in use, and 0.7 s with 100. On AWS, where it takes two
    deliveries, it was not measured. If a check is dead-lettered, its results look current until the next publication
    or a redrive, and the [dead-letter alarm](./messaging.md) reports it.
  - Replayed on the four real Focus surveys the tests hold, a normal day and a Copom decision that came as surveyed
    recalculate nothing, and a surprise recalculates once. Recalculating on every import instead would do it for every
    simulation on the market almost every business day.
  - _Rejected:_ results that record the values they read, as this was first built. They would be outdated at once, and
    only where a value they read changed, but every list had to load curves and steps to compare them, and one use case raised the
    events of aggregates it did not change. Also rejected: the last published date in the event, which misses the change of a lost
    message.
- `Curve.edit()` compares interval structure, so a user moving an end or splitting an
  interval causes a harmless recalculation.

### Input fingerprint

Decided 2026-10-28. A stored value derived from other state records one
`InputFingerprint` (`@investflow/shared-domain`): the versions of the inputs
it was computed from, as a canonical string such as
`v1|simulation:4|offerTerms:2|forecastValues:3|methodology:"cdb-252-v1"`. It is
current exactly when the recorded fingerprint equals the one built from the
current versions; for a simulation's result, `SimulationResultValidity`
compares them, and the result is settled when it is current and its
calculation `CALCULATED`. One factory on the owner builds it,
`SimulationResult.inputFingerprintFor()` for simulations, from the
simulation revision, the offer's `termsRevision`, the `valuesRevision` of its forecast or curve, and the title type's
methodology version (`null` for a
premise that could not be read). A deleted offer, curve, or forecast makes the premises
`null`, for the calculation and for every reader, so a result stops being
current at the deletion.

What stands for the index values depends on what the simulation follows (decided 2026-12-25):

| Follows                              | Input                                    |
| ------------------------------------ | ---------------------------------------- |
| A forecast, the market's or a user's | `forecastValues:3`, its `valuesRevision` |
| A user's curve                       | `curveValues:19`, its `valuesRevision`   |
| Nothing (prefixado)                  | `curveValues:null`                       |

- The curve with the published values of a forecast's index is left out: when a value published changes what is read, the
  forecast's revision rises.
- `SimulationResult.inputFingerprintFor()` takes the whole premises and decides alone which of them count. The mapper of
  the read side (`SimulationInputFingerprintMapper`) only converts.
- _Rejected:_ the forecast's revision with the last published date, which outdates every result each business day.
- The text for fixed rates and users' curves did not change, so those results stayed current in the release. Those on the market are
  calculated again once, by a [post-migration script](./deployment.md#post-migration-scripts).

Rules for every fingerprint:

- **Compared, never parsed.** Nothing reads an input back out of a
  fingerprint, so its encoding can change; a new input or a changed meaning
  takes a new encoding version, which makes every recorded fingerprint
  differ.
- **Readable, not hashed.** The inputs are short, so the string
  itself is the fingerprint: it cannot collide and a row shows what a result
  was computed from. Hash only inputs too large to store.
- **Revisions stay the concurrency tokens.** `revision` guards concurrent
  edits and the worker's conditional save; the fingerprint only says what a
  derivation was computed from.
- **The methodology version is internal.** It is recorded only through the
  fingerprint and never shown.
- **It changes only where figures change (decided 2026-12-23).** The version
  is asked for per investment date, so the 2027 LCI and LCA income tax leaves
  results of earlier investments current. A new version queues nothing: the
  affected results read "Desatualizado" until the simulation is saved again,
  or one of its premises changes. A rule that only adds a figure, such as the custody
  fee of Tesouro Direto, which is zero for every other title, changes no version.

## Recalculation

Settled on 2026-10-12. `docs/architecture/event-flow.md` walks through the
flow with diagrams and every failure case.

A simulation has one current result. It stores what it was computed from as
one input fingerprint (see "Input fingerprint"). The current fingerprint is
built from the current references, not copied, so it can never drift from
them.

The calculation state is a `SimulationCalculation` value object of the
`Simulation` aggregate, persisted in a 1:1 `simulation_calculation` table next
to `simulation_result`; nothing about it is stored on `simulation`.

| Status       | Meaning                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `PENDING`    | The inputs changed; a calculation message is queued or being processed.              |
| `CALCULATED` | The stored result matches the inputs the calculation row applies to.                 |
| `INVALID`    | A business rule blocks the calculation; the reason code and metadata are stored.     |
| `FAILED`     | A technical failure exhausted the queue's retries and the message was dead-lettered. |

Every status also records `changedAt`, the simulation revision it was
written for, the input fingerprint of its outcome (`CALCULATED` and
`INVALID` only), and the cause of the last queuing: its kind
(`CREATED`, `SIMULATION_EDITED`, `METHODOLOGY_CHANGED`, `RETRY_REQUESTED`,
`PREMISES_CHANGED`) and the actor (`null` for system processes). The cause is
set when the simulation is queued and kept by the outcome. Fan-out writes no
calculation rows, so a premise change cannot set it when queuing; instead
(decided 2026-10-31) an outcome recorded while the simulation is not pending
gets `PREMISES_CHANGED`, since the simulation's own create, edit, and retry
always mark it pending first. It does not tell an offer change from a curve
change: that would need the fan-out to carry the cause, which the queued
calculation event does not. Only the current
state is kept; there is no transition history.

- **Requests validate synchronously, then calculate asynchronously.** Creating
  or editing a simulation checks visibility in the application and calls
  `SimulationCalculationService.validate()`: the `InvestmentScenario` rules
  (principal, period, minimum term, business days, and index values that are
  present when required, compatible, and not deleted). Their coverage is checked only by the calculation. The use
  case then persists the simulation as `PENDING` and raises the event of what
  happened (`SimulationCreated`, `SimulationEdited`, or, for "Tentar
  novamente", `SimulationCalculationRequested`) in the same transaction; the
  calculation consumer handles all of them. Nothing is
  calculated inside the request, so calculation cost is not bounded by
  request timeouts.
- **Calculation is a domain service.** `SimulationCalculationService`
  combines the simulation, its offer, the `IndexValuesUsed` it follows, and `InvestmentCalculator`,
  and returns an outcome: `CALCULATED` with a `SimulationResult`, or
  `INVALID` with the reason. Technical failures are thrown, never recorded.
  `Simulation.recordCalculation()` accepts an outcome only for the
  simulation's current revision and owns the state transition.
- **Delivery is the queue's job.** The calculation consumer reads the
  `simulation-calculations` queue, a FIFO queue grouped by simulation, so one
  calculation per simulation is in flight at a time across every worker (see
  "Exclusivity per aggregate" in `messaging.md`). The visibility
  timeout keeps a message with one worker; a worker that dies leaves its
  message to reappear; a failing
  message is retried until `maxReceiveCount` and then dead-lettered; a
  consumer bound to the dead-letter queue sets `FAILED` unless the
  simulation's outcome is current (see Failures); `EventDispatcher`
  skips duplicate deliveries. There are
  no leases, claims, or `CALCULATING` status, and domain code knows nothing
  about queues.
- **Conditional writes.** Edits always overwrite the calculation row with
  `PENDING`, whatever is in flight; fan-out writes no calculation rows (see
  Fan-out). A worker calculates from current
  state, never from the event payload, and its save requires the row to still
  apply to the simulation revision it read. Otherwise it discards the outcome and
  acknowledges the message: whatever made its inputs out of date queued its
  own message. The check does not cover the revisions of the premises, and
  does not need to: a premise change queues a message in the same simulation
  group, which is delivered only after the running calculation finishes and
  then calculates from the latest premises. An outcome from an older premise
  can therefore land, shown "Desatualizado", but it is never the last write.
  Late, duplicate, or concurrent deliveries therefore cannot leave a stale
  state behind.
- **Failures.** The dead-letter consumer loads the premises as the
  worker does and records `FAILED` over `PENDING` or over an outcome for older
  inputs, including a result made stale by a premise change whose
  recalculation failed. An outcome current for the premises stands, since a
  newer request may have succeeded meanwhile. Its write requires the row to be
  unchanged since it was read (status and `changedAt`), because the worker
  reads another queue and can record an outcome in between (decided
  2026-10-29).
- **Fan-out** (decided and built 2026-10-26). A splitter in the
  simulations feature: `SimulationRecalculationConsumer` handles the facts
  that affect a calculation (`OfferTermsChanged`, `OfferDeleted`,
  `CurveValuesChanged`, `CurveDeleted`,
  `IndexForecastValuesChanged`) directly, with no intermediate
  "recalculation requested" event, so offers, curves, and forecasts know nothing about
  simulations. Its use cases (`RecalculateOfferSimulationsUseCase`,
  `RecalculateCurveSimulationsUseCase`, and `RecalculateForecastSimulationsUseCase`, one per premise) read the ids of the
  live simulations that use
  the premise from the repository (such as `SimulationRepository.findIdsByOffer()`,
  which returns an array) and record one
  `SimulationCalculationRequested` per id through `DomainEventRecorder`, all
  in the consumer's single unit of work: all or nothing, no paging, no
  aggregates loaded, no calculation rows written. The calculation worker
  then handles each request as usual. That transaction grows with the number
  of simulations, a deliberate simplification (see the planned
  [Fan-out at Scale](../implementation/planned/fan-out-at-scale.md)). While a
  recalculation is on its way the screen shows the
  derived "Desatualizado", not "Calculando", until its new result lands
  within seconds. Storing that a recalculation is queued, by fan-out writing
  `PENDING` or in an event-kept projection, is not worth it for those
  seconds (decided 2026-10-29). The fan-out queue has a dead-letter queue but
  no consumer bound to it: a dead-lettered fan-out wrote nothing, so its
  simulations stay honestly "Desatualizado" until saved again or until the
  message is redriven, which an alarm on the dead-letter queue should
  prompt.
- **Workers skip current work.** `CalculateSimulationUseCase` returns early,
  acknowledging the message, when the calculation already applies to the
  current inputs: a `CALCULATED` or `INVALID` outcome whose input
  fingerprint equals the current one, including an `INVALID` for a missing
  premise that is still missing. `PENDING` and `FAILED` always
  calculate. Replays, duplicates, and overlapping fan-outs therefore cost one
  read.
- **Deletion requeues like a change.** Deleting an offer or curve fans out
  like a terms or values change; the worker finds the premise missing and
  records `INVALID` with `OFFER_NOT_FOUND` or `CURVE_NOT_FOUND`. Fan-out
  never writes `INVALID` itself: a simulation switched to another premise
  meanwhile is merely recalculated.
- **`INVALID` is scoped to its inputs.** Any change to them queues a new
  calculation.
- **Convergence without a sweep.** The outbox writes each event in the same
  transaction as its change, and SQS redelivers a message until it is handled
  or dead-lettered, so no change is left without a calculation, or, for a published value, without a check of each forecast.
- **Reads** return the last successful result together with the status, its
  cause, and whether it is settled (`SimulationResultValidity`), so the
  screen can show
  "Calculando" or "Requer ação" over the previous values. The details screen
  polls the same endpoint about every 3 seconds whatever the status; the
  monthly balances refetch only when the result's `calculatedAt` changes. A
  change token with `ETag` and `304` can be added to the same endpoint if
  polling load ever shows up; real-time push is future work.
- An investment plan's status is never stored: `InvestmentPlanStatus`
  derives it at read time from its members (`InvestmentPlanMember`, which
  says whether its result is current), counting
  those in update (`PENDING`), with a pending issue (`INVALID`, `FAILED`),
  and with an outdated result (`CALCULATED` but not current). Outdated is
  kept apart from in update on purpose: a methodology change or a
  dead-lettered fan-out leaves a result stale with nothing queued, and
  counting it as in update would show the plan updating and poll forever. Since fan-out writes no calculation rows,
  members waiting for a premise recalculation count as outdated too.
