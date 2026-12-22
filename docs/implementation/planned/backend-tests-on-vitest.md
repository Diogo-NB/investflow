# Backend Tests on Vitest

> **Status: pending, agreed 2026-12-21, next after the NestJS 12 upgrade.**
> Delete this file once it ships.

NestJS 12 ships only ES modules. Jest runs each test file in a sandbox built
on Node's `vm`, where loading them needs `--experimental-vm-modules`, set for
every `test` target in `nx.json`. The flag affects tests only, never the
deployed apps, but Node may change what it enables. Vitest, which the web
projects already use, does not need it.

## Scope

- Move the backend projects' unit and integration tests from Jest to Vitest,
  and `jest.fn()`, `jest.spyOn()`, and fake timers to their `vi` equivalents.
- Remove Jest, `ts-jest`, the `jest.config.*` files, and the flag.
- Raise the web projects' pinned Vitest version only if this needs it.

## Open question

Nest's dependency injection reads the constructor types TypeScript emits as
decorator metadata. Confirm which transform keeps them under Vitest 4 before
migrating every project.

## Done when

`pnpm check:integration` passes with the same tests as before and nothing in
the repository mentions Jest or the flag.
