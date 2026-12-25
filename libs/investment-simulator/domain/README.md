# Investment Simulator Domain

Framework-free business rules for the Investment Simulator bounded context.
This project owns aggregates, value objects, domain services, events, and
domain errors. It must not import NestJS, Prisma, AWS SDKs, application code, or
infrastructure code.

Consumers import its public API through
`@investflow/investment-simulator-domain`.

Source is organized by plural business feature. Cohesive domain types stay
shallow within `src/lib/offers`, `src/lib/simulations`,
and `src/lib/calculations` instead of being split across global aggregate,
value-object, and error folders. Simulations own the user's simulations and
their current results; calculations own the calculation scenario, the
calculator domain service, taxes, and calculation results.

## Offer catalog

`Offer` is one aggregate with the same ownership and revision rules as
`Curve`: the title type (fixed, and through it the methodology and taxation),
the editable name, optional issuer name, maturity, redemption, and
remuneration, an owner, a revision, and soft deletion. The issuer is a plain
name, not a separate aggregate. Variants from one issuer are separate offers;
grouping them is left to screens. Changes raise `OfferCreated`,
`OfferTermsChanged` (maturity, remuneration), `OfferDetailsChanged` (name,
issuer, redemption), and `OfferDeleted` carrying only the offer's identity,
and a stale client revision is `OFFER_REVISION_CONFLICT`. Besides the
revision, `termsRevision` rises only with the terms, so results stay current
when an offer is renamed.

## Remuneration and indexation

`RemunerationTerms` (`offers/terms/remuneration`) is what a title pays, one of two:

- `FixedRateRemuneration`: an annual rate, with no index.
- `IndexedRemuneration`: an index, a form and a rate. `INDEX_PERCENTAGE` pays a share
  of what the index earns each day (110% of the CDI), and only of an index quoted as an
  annual rate. `INDEX_PLUS_RATE` compounds an `AnnualSpread` over the index (IPCA + 6%):
  above -100%, so it can be zero or negative, unlike every other `Rate`.

Its `basis` is the remuneration without the rate: the index and the form, or null for a
fixed rate.

The codes the API and the database use for them (`CDI_PLUS`) belong to
`RemunerationCodec`, in the application layer.

`Indexation` (`offers/terms/indexation`) is how a title follows its index until
maturity. `periodsFrom(investmentDate)` answers `IndexationPeriod`s: the business days
that earn, the period of the index whose value they earn, and the share of it each day
earns.

- `DailyIndexation`: each business day earns 1/252 of the annual rate in force on it.
- `MonthlyIndexation`: the title is corrected on a monthly anniversary by the variation
  of one month, `lagMonths` before the anniversary's. The variation is spread over all
  the business days between two anniversaries, even those before the investment.
  Anniversaries are counted from maturity, so a 31st does not become a 28th after a
  February.

No contract is stored, so `Indexation.underB3Default()` applies B3's default one. Its
table is the only place that chooses daily or monthly by index, and a new index does
not compile without an entry. The IPCA of two months before applies when the maturity
day is before the 15th, and of one month before otherwise. A contract of another kind,
such as a yearly correction, would be another `Indexation`.

## Title type rules

`TITLE_TYPE_RULES` (`offers/title-type-rules.ts`) is the single place that says
what differs by title, keyed exhaustively by `ETitleType` so a new title does
not compile until its rules exist: the methodology version for an investment
date, the regulated minimum terms in months, the income-tax policy, and what an offer
of the title accepts. CDB and `TREASURY_BOND` use `RegressiveIncomeTaxPolicy`. LCI and LCA use
`FlatIncomeTaxFromInvestmentDatePolicy` (exempt under Lei nº 11.033/2004 when
invested before 2027-01-01, 5% under Lei nº 15.588/2026 from then on). `MinimumTerm`
is longer for a title corrected monthly, and applies to every investment date: none or
12 months for a CDB, 6 or 36 for an LCI, 6 or 12 for an LCA. Consumers read the table instead of branching on the title.
Accrual does not vary by title, so there is no per-title calculator.

`TitleRemunerations` says which remunerations a title is sold with, and for each the day
of the month it matures and its `CustodyFeePolicy`. Banks sell any
(`unrestricted()`). `TREASURY_BOND` accepts three, one per bond of the Tesouro Direto.
`Offer` checks them, the redemption, and the issuer on creation and on edit, so a bond
and its maturity change together.

## Curves

`Curve` is one aggregate: the index (fixed, and through it the value
convention), the editable name, description, and intervals, an owner, and a
revision. Alternatives of one index are separate curves; grouping them is
left to screens. A `null` owner is the system: a user sees system curves and
their own, and changes only their own (`isVisibleTo()`, `canBeChangedBy()`).
`duplicateFor()` creates a private copy with the same content and no link to
its source.

Every change increments the revision once and raises past-tense events
(`CurveCreated`, `CurveValuesChanged` for the intervals,
`CurveDetailsChanged` for the name and description, `CurveDeleted`) carrying
only the curve's identity; an edit of both raises both. `valuesRevision`
rises only with the intervals a user edits, so results stay current when a curve is
renamed. An edit that changes nothing keeps the revisions and raises nothing.

On a system curve, `applyPublishedValues()` continues the last interval as the index's convention says, raises the revision
alone, and raises `CurvePublishedValuesApplied`. What is expected afterwards is not in the curve.
`assertRevision()` reports a stale client revision as
`CURVE_REVISION_CONFLICT`.

## Index forecasts

`IndexForecast` is what is expected of one index: the index (fixed), a name, and `ForecastStep`s, each a start date and
the value from then on, never two on the same date. A `null` owner is the market's, one per index, which `applySurvey()` changes with
a newer Focus survey and which may have no steps yet; a user's has 1 to `STEP_LIMIT`. `edit()` and `delete()` receive who
asks and refuse anyone but the owner, so nobody changes the market's; `delete()` then refuses while simulations use it. It says
nothing about the past. `valuesRevision` is what results on it record, and rises with `IndexForecastValuesChanged` when the values
read on it change: when its steps do, or when `applyPublishedValues()` finds that a published value is not the one it expected.
That one never changes a step, and compares since `valuesRevisionPublishedThrough`, the last date published when the
revision last rose, so it also notices a publication it was not told of. A survey also raises `IndexForecastSurveyApplied`, even when none does. `INDEX_FOLLOWING_SURVEY_OF`, beside the
conventions below, says which index's forecast takes the same survey next: the CDI's, after the SELIC's.

`IndexValuesUsed` is the values of one index that a calculation reads: the `published` ones, the last of them
`repeated` until something else is expected, and the `expected` ones. The last value holds onwards.
`valueOver(period)` and `checkCoverage(periods)` answer from it, and `changesFrom()` lists its values without equal
neighbours, so two can be compared. `IndexValuesUsedBuilder` builds it for each
calculation from a curve and the forecast that continues it, or from a user's curve alone.
`IndexValuePublication` compares it before and after a publication, to tell whether it contradicts a forecast.

## Index value conventions

`INDEX_VALUE_CONVENTIONS` (`curves/index-value-convention.domain-service.ts`) is
the single place that says what a value of each index means, keyed exhaustively by
`EEconomicIndex` so a new index does not compile until it has one. An
`IndexValueConvention` decides which intervals are valid, which dates between two
intervals are missing a value, how a published value continues the last
interval, how a survey's medians become steps, which steps still count after the last
published value (`expectedAfter()`), whether a value is an annual rate, and what it amounts to in a year. `Curve` delegates to it and never branches on the index.
It knows nothing of the titles that read it.

- `AnnualRateConvention` (CDI and SELIC): an effective annual rate, base 252,
  never negative. Only business days need a value, and a rate stays in force over
  the days with nothing published. Its medians are of the target SELIC: the steps
  stay 0.10 points below them, and reach those after the last meeting surveyed in
  equal steps, one per Copom meeting. A published rate holds until the next
  step to come; with none to come, the last step holds.
- `MonthlyVariationConvention` (IPCA): the change over each calendar month, which
  can be negative. Intervals cover whole months, and a month with nothing
  published is a gap. A year's median is spread evenly over the months after the last
  one surveyed on its own. A published month says nothing of the next, so the step in force goes on after it.

`AssumedIndexValues` says where the values read stop being known: `usedFrom`, the first date that reads an expected value, and
`heldFrom`, the first that holds the last one onwards.
`SimulationAssumptions` joins it to the title's `Indexation` and
`CustodyFeePolicy`, as what calculating a simulation's
current terms takes for granted.

Technical creation and update timestamps remain in persistence. Offers do not
validate future or business-day maturity dates at this stage, only the day of the
month of a title that has one. Deletion does
not restrict catalog aggregate updates; command repositories exclude deleted offers
from lookups and report them as not found.

## Simulation inputs

`InvestmentInputs` is what a simulation invests: the principal, the investment
date, and the ID of the forecast that says the index's values, or that of a user's curve; never both, and neither for a fixed
rate. The terms come from the
offer the simulation references.

## Investment calculation domain service

`InvestmentCalculator` is a synchronous, framework-free domain service under
`src/lib/calculations/investment-calculator.domain-service.ts`. It calculates an
`InvestmentScenario`: principal, investment and maturity dates, title type,
and what the investment earns (`InvestmentAccrual`): a fixed rate, or an indexed
remuneration with its indexation and `IndexValuesUsed`. It does not know aggregates, persistence, or clocks.

```typescript
const calculator = new InvestmentCalculator();
const scenario = InvestmentScenario.create(props);
if (scenario.isErr()) return scenario;
const result = calculator.calculate(scenario.value);
```

`InvestmentScenario.create()` validates everything but the coverage of the index values: the
investment date precedes maturity, the title's minimum term
(`INVESTMENT_TERM_TOO_SHORT`, measured with `CalendarDate.addMonths()`), index values are
present exactly when the remuneration requires one, matches its index, and is not
deleted, and both dates are business days (only the investment date for a title that
can mature on another day). The calculator then runs a linear pipeline:

1. Growth: `Indexation.periodsFrom()` says which values of the index the title earns,
   and `IndexValuesUsed.checkCoverage()` reports every one it lacks at once; gaps are never
   filled. `IndexedRemuneration.dailyGrowth()` applies the rate to each, calculated once
   per distinct value. A fixed rate has a single growth and reads no index.
2. Balances compound the growth of each business day, which shows on the next one.
   The days exist only here: `BalanceEvolution.fromDays()` keeps their months.
3. `TaxCalculator` assesses IOF and income tax on the gross earnings over the
   term's calendar days, `CustodyFeePolicy` charges the balance of each day, and the
   result is an `InvestmentProjection`.

Only step 1 returns expected failures. Steps 2 and 3 are plain
arithmetic, wrapped once so that numeric overflow becomes
`INVESTMENT_CALCULATION_FAILED`. Every title type is calculable. SELIC
means effective SELIC annualized on a 252-business-day basis. Rates use decimal
fractions: `0.12` is 12% annually and `1.05` is 105% of an index. Each result
fingerprints its title's `methodologyVersionFor(investmentDate)` from
`TITLE_TYPE_RULES`; change it for the investment dates whose figures a change to
formulas, conventions, taxes, or the business calendar affects.

Results differ from B3's by cents, because it rounds each step and InvestFlow does
not. The specs compare them with published CDI, SELIC, and IPCA values.

The rate on an interval's starting business day produces the balance at its
ending business day. A Friday-to-Monday interval accrues one factor using
Friday's rate. Maturity needs no index value of its own.

`InvestmentProjection` is the investment held to maturity. It stores only what
the calculation produced and derives the rest, so its figures cannot disagree:

- the `InvestmentTerm`: investment and maturity dates, the payment date (the next
  business day when maturity is not one), business days (interest and returns) and
  calendar days until the payment (taxes).
- `balanceEvolution`, a `BalanceEvolution`: the principal and each month's
  business days and closing balance, gross, since taxes are due only at
  maturity. It derives what each month earned, alone and accumulated, is built
  from days or from stored months, and must cover the term.
- `taxes`, the `TaxAssessment` of IOF and income tax with their bases, rates,
  and total.
- `custodyFee`, which is not a tax and lowers none; zero for a title without one.
- `gross` and `net`, two `MaturityOutcome`s on the same principal: the final
  balance (the evolution's last one, or that less every tax and the custody fee), the earnings
  (rendimento), and the `RateOfReturn` (rentabilidade) for the period,
  annualized over 252 business days (so a prefixed offer's gross annual
  return equals its rate), and as the equivalent constant monthly rate.

`RateOfReturn` is what an amount earned relative to the principal; `Rate`
stays for contracted and tax rates. Returns assume the investment is held to
maturity and add no methodology version, since they change no existing
figure; a future change to their definition must bump it.

`TaxCalculator` is a separate, infallible domain service. Each title type's
`IncomeTaxPolicy` selects the `Rate` for a term: the regressive one by holding
period in calendar days from explicit brackets, the flat one by investment date,
recording an exempt income tax (null rate, zero amount) before it. `IofPolicy` owns the
regressive IOF table, using shared `Rate` values for its nonzero rates, and
exemption from day 30 onward. The tax calculator names
the positive taxable earnings and income-tax base after IOF explicitly. Taxes
use calendar days and IOF before income tax, without reducing daily gross
balances. Calculations preserve decimal.js default precision without business
rounding. This does not reproduce B3-specific truncation and rounding.

## Simulations and results

`Simulation` references an offer by ID and holds its `InvestmentInputs`, an
owner, a revision, its `SimulationCalculation`, its last successful
`SimulationResult`, and optional soft deletion that keeps the first instant.
Changing the offer or the investment increments the revision; deleting does
too. `assertRevision()` reports a stale client revision as
`SIMULATION_REVISION_CONFLICT`.

Calculation is asynchronous. `Simulation.create()`, `edit()`, and
`requestCalculation()` set the calculation `PENDING` with its cause (kind, actor) and raise `SimulationCreated`, `SimulationEdited`,
and `SimulationCalculationRequested` respectively, all handled by the
calculation consumer; `edit()` does so even when nothing changed, so saving picks up changes to the
premises. Deleted simulations reject both. `recordCalculation()` accepts a
`CALCULATED` or `INVALID` outcome only for the current revision of a
simulation that is not deleted, keeps the cause, and keeps the last result when
the outcome is invalid. `markCalculationFailed()` applies only while the
calculation is pending. `SimulationCalculation.appliesTo()` tells whether a
`CALCULATED` or `INVALID` outcome was recorded for given inputs.

`SimulationCalculationService` combines the offer's terms with the investment
into the calculable `InvestmentScenario`. `validate()` returns the first rule
that breaks: principal positive BRL, investment before maturity, minimum term,
index values exactly when the remuneration requires them, of its index and not
deleted, and business days.
`calculate()` also checks curve coverage and returns a `CALCULATED` outcome with
the result or an `INVALID` one with the broken rule; a numeric failure throws
so the calculation is retried, and passing a curve other than the referenced
one is an invariant breach. `isCurrent()` tells whether the recorded outcome
already applies to the current premises (and, for a result, the current
methodology), so the worker can skip the calculation.

`SimulationResult` is the single current result: the whole
`InvestmentProjection` (whose term is the period it covered), the
`calculatedAt` instant, and the `InputFingerprint` of what it was calculated from, built by
`SimulationResult.inputFingerprintFor()` (see "Input fingerprint" in
[Recalculation](../../../docs/architecture/recalculation.md)). A new successful calculation replaces
it. `SimulationResultValidity` tells whether it is still current.

`RemainingTerm.at(today, investmentDate, maturityDate)` is computed at read time
from the current dates, not the result. It counts calendar days from today, or
from the investment date while that is in the future (`NOT_STARTED`); it is
zero on the maturity date and `MATURED` afterwards. Its split into years,
months, and days adds calendar months to the start as the LCI and LCA minimum
term does.

## Building

Run `pnpm nx build investment-simulator-domain` to build the library.

## Running unit tests

Run `pnpm nx test investment-simulator-domain` to execute its tests.
