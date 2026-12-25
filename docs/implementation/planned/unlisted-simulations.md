# Unlisted Simulations

> **Status: agreed 2026-12-24, not started.** Step 6 of [Version 2.0.0](./version-2.md). The model
> is settled; the expiry has an open decision. Delete this file once it ships.

Every simulation is stored, but the lists show only the ones the user chose to keep.

## Why

In a real conversation with the assistant (2026-12-24), questions such as "what if
it goes to 2030?" left seven simulations in the user's list. Storing them is fine;
filling the list with them is not. What the user calls saved is what they see in
the list, not what is in the database.

## Decided

- **One fact on `Simulation`:** whether it is listed (`isListed`, name to confirm). It
  follows simulation-scoped offers, which are stored and appear in no list until
  "Salvar como oferta" (see "Model" in
  [Recalculation](../../architecture/recalculation.md)). [Simulation Own Terms](./simulation-own-terms.md) comes first and
  may change that model.
- **One path.** An unlisted simulation is validated, calculated, taxed, compared,
  and recalculated like any other. No rule is duplicated or gets a variant.
- **Defaults:** the web app creates listed simulations, as today. The assistant
  creates unlisted ones, unless the user asks to save, and offers to keep the
  useful ones.
- **Keeping one raises its `revision` and recalculates it**, as an edit does.
  Without a new revision, an edit read before the change would pass the revision check and
  write the old value back. The figures stay the same.
- **Plans accept only listed simulations**, so a plan never holds one the user
  cannot find. The assistant keeps it first, then adds it, in two requests: each
  changes one aggregate.
- **They expire** 30 days after they were created, through the existing deletion.
  Otherwise every change to their curve would recalculate them forever. This is a
  follow-up, and an old conversation may then name a simulation that is gone.
- **They do not block deleting a [user's forecast](./user-index-forecasts.md).** Only listed simulations
  do: the user could not find the ones to change. Deleting a forecast then raises an
  event of its own, so the unlisted ones are recalculated and say that their forecast is gone.
- **No screen lists them** at first.
- **The simulation's own page** says when it is not listed, and offers to keep it.

## Scope

- The column, with every existing simulation listed.
- `ListSimulationsQueryHandler`, the only query that decides what is listed, leaves them
  out. The home and the simulations counted before changing an offer or a curve
  use it too, so those counts leave them out as well. The workspace, the
  comparison, and the monthly balances read by id and do not change.
- The `SimulationRepository` lookups by offer, curve, and forecast keep returning them:
  recalculation needs them, and so does the check that a simulation's own terms have
  one user.
- The web app's simulation page shows that a simulation is not listed, with an action to
  keep it.
- The API's creation accepts whether it is listed, and an operation of its own keeps one.
- MCP: `create_simulation` says when to list, a new tool keeps a simulation, and the
  descriptions stop saying that every simulation goes to the user's list.
- MCP, in the same pull request: `compare_simulations` answers only what a comparison
  needs (terms, net result, taxes, custody fee, assumptions, and standing). For four simulations it
  answered about 8 KB, mostly what the assistant already had.

## Rejected

- **Temporary simulations calculated without being stored**, for these questions. The rules around the calculator are tied to
  stored simulations: which terms a title accepts, who can use an offer or a forecast, how comparisons rank, and
  the shape of a result. Calculating without storing would need each of them to have a second user, or a copy.
- **The list as an aggregate, or one shared with `InvestmentPlan`.** They look alike, but a
  plan holds what is invested together, so it has totals and a limit of 50. A list of
  everything has no limit, would change two aggregates per creation, and would make
  every creation of a user compete for one row.
- **Creating and comparing several in one tool call**, for now: it saves a call or two,
  and must report the ones refused beside the ones saved.

## Open decisions

- What runs the expiry, and whether opening or editing a simulation postpones it.

## Done when

- A "what if" asked to the assistant leaves the user's list unchanged, and keeping it
  puts it there with the same result.
- Simulations never kept are deleted after 30 days.
- The PRD, the simulation and plan screen files, the MCP server doc, Recalculation, and
  Current State describe it, and this file is deleted.
