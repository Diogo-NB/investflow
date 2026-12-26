# Return Above Inflation

> **Status: in [Version 2.0.0](./version-2.md), step 6; not started (2026-12-24).** The direction is
> agreed; the product rules below are not. Delete this file once it ships.

Show how much an investment earns above the IPCA, after taxes ("rentabilidade real").

## Why

Every return is nominal, so IPCA + 7.4% and 100% of the CDI do not show which one
protects the money better. The user asked exactly that, and the assistant worked it out by hand.
The PRD leaves it out of the MVP and lists it under "Evolução Futura".

## Scope

- The net annual return above inflation, beside the nominal one, in the web app and in
  the MCP answers.
- One domain rule that every reader uses, never a query handler, a tool, or the browser. The accumulated inflation of a
  period belongs in `IndexValueConvention`, which today has only `annualEquivalentOf()`: what one value amounts to if it
  lasts a year, not what the values of a period add up to.

## Decisions needed first

1. **Which IPCA.** The market's, or a user's forecast. Recommended: the
   simulation's own when it pays the IPCA, and the market's otherwise. A comparison must use one for
   all, or the ranking would mix inflation scenarios.
2. **Which months count.** An IPCA title is corrected by earlier months, not by those of
   the investment itself.
3. **Stored or derived when read.** If stored, every simulation depends on a forecast of the
   IPCA: its input fingerprint changes, and each IPCA update recalculates
   all of them (see [Fan-out at Scale](./fan-out-at-scale.md)). Recommended: derived.
4. **What to answer when the IPCA is weak or missing.** After the last expected month, the last value is held, so a long
   investment rests on it. Recommended: answer, and say from which month. Before the first stored month there is no value.
   Recommended: no return above inflation, and say why.

## Possible later addition

The IPCA of each calendar year, such as "what is the IPCA forecast for 2028?", with how much of the year is published and how
much is expected. The app stores monthly changes, so today an assistant reads every month and compounds them itself. It was
a step of its own in 2.0.0 until 2026-12-26. A year with values for only some months would answer those, with their dates,
never annualized.

## Done when

A simulation and a comparison show the return above inflation and the inflation assumed, the PRD
owns the rule, and this file is deleted.
