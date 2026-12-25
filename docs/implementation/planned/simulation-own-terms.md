# Simulation Own Terms

> **Status: agreed 2026-12-24, not started and not designed.** Step 5 of [Version 2.0.0](./version-2.md), in a pull request of its
> own, before [Unlisted Simulations](./unlisted-simulations.md). Delete this file once it ships.

Saving a simulation with terms of its own becomes one request that either happens completely or not at all.

## Why

A simulation's own terms are an `Offer` in the `SIMULATION` scope, so saving them takes two requests: the terms, then the
simulation. Each client coordinates them itself: `use-simulation-terms-saving.ts` and `use-simulation-terms-actions.ts` in the web
app, and `saveTerms` in the MCP simulation tools. When the second request is refused, the first one stays:

- Edited own terms recalculate the simulation with its old date and amount, while the screen says that saving failed.
- "Aplicar à oferta" has already changed the offer, and every simulation on it.
- Trying again can send the offer's old revision and get a conflict nobody caused.

## Direction

The simulation holds its own terms, so saving is one request and one transaction. This revises "Simulation-scoped offers (decided
2026-10-31)" in [Recalculation](../../architecture/recalculation.md#model), which stands until this is designed.

## Open decisions

1. How "Aplicar à oferta" works. It still changes two aggregates, the offer and the simulation.
2. How the link to the original offer, "Voltar à oferta", and "Salvar como oferta" work without an offer behind the terms.
3. How the offers that exist today in the `SIMULATION` scope are migrated.
4. How much of the postponed `OfferTerms` work it needs (see
   [Payments Before Maturity](./payments-and-credit-titles.md#terms-with-one-owner)).
5. What changes in the MCP tools.

## Done when

A refused save changes nothing, no client coordinates two requests to save terms, Recalculation and the simulation screens describe the
new model, and this file is deleted.
