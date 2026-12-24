# Investment Plan Report

> **Status: agreed for the end of [Version 2.0.0](./version-2.md), not designed (2026-12-24).** It may move to a
> later version. Delete this file once it ships.

Show how a plan is going: what the user expected when they made it, and what the current forecasts say.

## Why

Forecasts change every month and published values every day, so a plan's result moves. The app shows only the
latest one, and the user cannot tell whether the plan got better or worse, or why.

## The obstacle

A simulation keeps one result, and each recalculation replaces it. The original expectation is lost, and cannot be rebuilt
later because the forecasts it used changed too. The report needs a baseline saved when it happens.

## Decisions needed first

1. When the baseline is saved: when a simulation joins a plan, when the user asks, or both.
2. What it holds: the plan's totals, or each simulation's result.
3. Whether to keep only the baseline or a history, such as one point for each survey.
4. What happens to the baseline when the user edits a simulation or changes what the plan contains.
5. What plans that already exist show. Their original expectation is gone, so their baseline can only start at the release.

## Done when

A plan shows what was expected, what is expected now, and what changed, and this file is deleted.
