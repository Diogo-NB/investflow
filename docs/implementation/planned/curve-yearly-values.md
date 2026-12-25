# Curve Yearly Values

> **Status: agreed 2026-12-24, not started.** Step 4 of [Version 2.0.0](./version-2.md). Delete this
> file once it ships.

Answer what a curve amounts to in each year, such as "what is the IPCA forecast
for 2028?".

## Why

Asked for the IPCA up to 2028, the assistant read the whole curve since 2023 (about 6 KB)
and compounded the months in a script. Another assistant may not have one, and
compounding is a rule of the index that should not depend on the client.

## Scope

- Each calendar year of a curve with its value and whether it is published, forecast,
  held, or a mix, with the dates of each part.
- `get_curve` answers the years, and takes a period for the detailed values.
- The rule belongs to the domain, in `IndexValueConvention`, never to the tool or
  to a query handler. Today it has only `annualEquivalentOf()`: what one value amounts to
  if it lasts a year, not what the values of a year add up to.

- It covers a [user's forecast](./user-index-forecasts.md) as well as the market's, from the
  same index values a calculation reads, which are now one concept, `IndexForecast`, with one reading rule.

## Open decisions

1. What a year of CDI or SELIC means: the accumulated rate over its business days, or
   the rate at its end, which is what Focus surveys. Recommended: accumulated, named
   so that it is not read as the other.
2. How to answer a year the curve covers only in part. Recommended: the accumulated value of the
   part covered, with its dates, never annualized.
3. Whether the curve details screen shows the years too.

## Done when

The assistant answers a year's IPCA, CDI, or SELIC without calculating it, says how much
of it is forecast, and this file is deleted.
