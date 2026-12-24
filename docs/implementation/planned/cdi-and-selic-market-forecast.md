# CDI and SELIC Market Forecast

> **Status: next step, not started (decided 2026-12-23).** Do it right after the
> index plus a rate and Tesouro Direto work. Delete this file once it ships.

The IPCA curve follows the Focus forecast after its last published month. The
CDI and SELIC curves still hold their last published rate for the whole term.

## Why it matters

**Until it ships, comparisons favour CDI and SELIC titles.** The market expects
the SELIC to fall, from 13.75% to 10% at the end of 2030, and the curves do not
know it. For R$ 10,000 over five years from December 2026, before taxes:

| Title           | Today                       | With the forecast |
| --------------- | --------------------------- | ----------------- |
| 100% of the CDI | R$ 18,890                   | about R$ 16,900   |
| IPCA + 6%       | R$ 16,530 (already with it) | R$ 16,530         |

The CDI figure with the forecast is approximate: it uses the average rate of each
year between the surveyed year ends, minus 0.10 points.

**It will change existing results.** Every simulation that uses these curves
after their last published day is recalculated, mostly to lower values. Tell
users before or when it ships.

## What exists

- `IndexForecastSurvey`, its import and event, and `CurveForecast` on a curve
  serve any index; `AnnualRateConvention.forecastIntervals()` returns nothing yet.
- Focus surveys the target SELIC, not the CDI: by Copom meeting for two years
  (series `ExpectativasMercadoSelic`) and at each year end for five
  (`ExpectativasMercadoAnuais`).

## What differs from the IPCA

- **Values arrive every business day.** Each published one replaces the forecast for its
  date, so a forecast even slightly off the published rate would recalculate every
  simulation on the curve daily. The current rate should hold until the next Copom
  meeting, and the forecast start there.
- **One survey updates two curves.** Focus surveys the target SELIC, which moves both
  the CDI and the SELIC curves; an IPCA survey updates one.
- **Focus gives the SELIC as a level**, at a meeting or at a year end, not as a change
  over a period like the IPCA. `ForecastMedian` holds a month or a year today, so a
  survey value must say which of the two it is.

## Decisions needed first

- How the CDI and the effective SELIC follow the target one (both are usually
  0.10 points below it).
- Where the dates of future Copom meetings come from: Focus names a meeting
  (`R1/2027`), not its date.
- How the rate moves between year ends, after the last surveyed meeting.

## Done when

The CDI and SELIC system curves show published, forecast and held parts like the
IPCA one, the web and the assistant say so, and this file is deleted.
