# Small Fixes

> **Status: collected until 2026-12-26, not started.** Found while testing other work, and in no version. They fit one pull
> request. Delete an item when it is fixed, and this file with the last one.

## Defects

- **A deleted offer has two ways out, and the screens name one.** "Sem oferta, escolha outra" does not say that saving
  the simulation keeps the offer's last terms as its own. The text is in the PRD, the offer and simulation screens, and
  the result panel.
- **Balances that fail to load cannot be asked for again.** The result panel shows the failure with no button to retry.
- **An investment plan test fails now and then:** "totals the last results of the live members to the exact decimal". It adds
  amounts in the order the database returns them, and the twentieth digit can depend on that order.
- **At 390 px, "a.a." wraps to a second line** in the table of an index's values.

## Code

- **Two rules about a calculation live in use cases.** `CalculateSimulationUseCase.recordMissing()` decides what a missing
  premise means, and `FailSimulationCalculationUseCase` when a failure is recorded. They belong to the domain.
- **`apps/api` compiles without TypeScript's strict mode,** unlike every other project, so a null mistake there can pass.
- **`investflow-domain-application` is over 12 KB,** the size at which `investflow-planning` asks for a skill to be condensed.

## Questions for the user

1. Should an out-of-date result stay out of the comparison's ranking until it is recalculated? Today it is ranked by its last
   result and marked. Recommended: yes. It changes a rule of the PRD.
2. Should an investment plan's totals explain the custody fee and its exemption? Today they show only the amount.
