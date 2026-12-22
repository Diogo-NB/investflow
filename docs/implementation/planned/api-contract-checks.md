# API Contract Checks

> **Status: undecided.** Raised while building the
> [MCP server](../../architecture/mcp-server.md) and left out to keep its
> scope small. Revisit when a renamed or removed field of the API breaks a
> tool or a screen.

The web app and the MCP tools each declare the API fields they read, so a
field renamed in the API fails at run time, not in the build.

## Options

- **A compile-time compatibility check** (recommended): a type-level test that
  each client's schema accepts the query's output type. It changes no
  production code.
- **A contracts project** shared by the API, the web app, and the tools: one
  definition of each answer, at the cost of coupling the three and moving
  every existing type.

## Done when

Renaming a field that the web app or a tool reads fails `pnpm check`, or the
idea is dropped with its reason.
