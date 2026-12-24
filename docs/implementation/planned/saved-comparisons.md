# Saved Comparisons

> **Status: undecided (2026-12-24).** Revisit after
> [Unlisted Simulations](./unlisted-simulations.md) ships, if users want to return to
> a comparison. Delete this file once it ships or is dropped.

Keep a named comparison, such as "CDB IPCA+ ou CDI", with its alternatives.

## Why

A conversation with the assistant is often one question answered by several
simulations. A comparison exists only in the address of its page, and an investment plan
is the wrong place: it adds up what is invested together, and adding alternatives would
count the same money twice (see "Planos de Investimento" in
[the PRD](../../product/investment-simulator-prd.md)).

## Proposed shape

- An aggregate of its own with a name and the ids of 2 to 6 simulations. It reuses
  `SimulationComparison`, and its ranking is derived when read, never stored.
- It stays apart from `InvestmentPlan`. Both hold a set of simulations, but one ranks
  alternatives and the other adds up investments; one type with a `kind` would
  branch on every rule.

## Decisions needed first

- Whether it may hold unlisted simulations, and then whether they stop expiring. Recommended:
  yes to both, since the user finds them through the comparison.
- What happens when a deletion leaves fewer than two.

## Done when

The user can save, reopen, and delete a comparison on the web and through the
assistant, or the idea is dropped with its reason, and this file is deleted.
