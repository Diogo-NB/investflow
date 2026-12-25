# Return Above Inflation

> **Status: in [Version 2.0.0](./version-2.md), step 7; not started (2026-12-24).** The direction is
> agreed; the product rules below are not. Delete this file once it ships.

Show how much an investment earns above the IPCA, after taxes ("rentabilidade real").

## Why

Every return is nominal, so IPCA + 7.4% and 100% of the CDI do not show which one
protects the money better. The user asked exactly that, and the assistant worked it out by hand.
The PRD leaves it out of the MVP and lists it under "Evolução Futura".

## Scope

- The net annual return above inflation, beside the nominal one, in the web app and in
  the MCP answers.
- One domain rule that every reader uses. The accumulated inflation of a period should
  share its rule with [Curve Yearly Values](./curve-yearly-values.md).

## Decisions needed first

1. **Which IPCA.** The market's, or a [user's forecast](./user-index-forecasts.md). Recommended: the
   simulation's own when it pays the IPCA, and the market's otherwise. A comparison must use one for
   all, or the ranking would mix inflation scenarios.
2. **Which months count.** An IPCA title is corrected by earlier months, not by those of
   the investment itself.
3. **Stored or derived when read.** If stored, every simulation depends on an IPCA
   curve: its input fingerprint changes, and each IPCA update recalculates
   all of them (see [Fan-out at Scale](./fan-out-at-scale.md)). Recommended: derived.

## Done when

A simulation and a comparison show the return above inflation and the inflation assumed, the PRD
owns the rule, and this file is deleted.
