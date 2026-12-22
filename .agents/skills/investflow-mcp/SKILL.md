---
name: investflow-mcp
description: Implement, review, or refactor InvestFlow's MCP server and its tools, through which AI assistants use InvestFlow on a user's behalf. Use whenever a change adds, renames, or changes a tool, its description, input, or answer; edits files under apps/mcp or libs/*/mcp; touches how assistants sign in, token exchange, or the MCP clients of the Keycloak realm; or changes a user capability of the API or web app that a tool exposes. Do not use for configuring third-party MCP servers in Claude Code.
---

# InvestFlow MCP

`apps/mcp` is a client of the HTTP API, a peer of `apps/web`. Decisions and
pending work are in `docs/implementation/planned/api-mcp-server.md`.

## Boundaries

- `apps/mcp` is a thin Nest app on `@nestjs/mcp`: it owns authentication,
  token exchange, and which contexts' tools are served.
- Tools live in `libs/<context>/mcp`, feature-first and laid out like the
  API's controllers: `<feature>/tools` holds one class per feature
  (`offer.tools.ts`) with a method per tool, and its inputs in `requests/`;
  `<feature>/api` the client and zod schemas of the endpoints they call. The
  context's `*-mcp.module.ts` lists them and is its only export.
- `libs/shared/mcp` holds what every context's tools need: `InvestFlowApi`,
  `@InvestFlowTool()`, `CurrentToolCall`, `PendingWorkWaiter`, and common
  fields. Nothing about one context goes there.
- Tools call the API through `InvestFlowApi` and hold no business rule. MCP
  projects never import a domain, application, or infrastructure project, not
  even a type; lint enforces it.
- API answers are `unknown`: the client parses them with a zod schema of the
  fields the tools need, which drops the rest (tolerant reader).
- It never imports `shared-infrastructure`, which would bring Prisma into a
  service without database access. Its variables are in
  `apps/mcp/src/app/server.config.ts`.
- It keeps no state between requests and does no work while idle.

## Authentication

- Accept only tokens whose audience is `investflow-mcp`, and never send one
  to the API: `ApiTokenExchange` swaps it for the same user's API token.
- Providers serve every user at once. Never keep a user's token or data in a
  field; `CurrentToolCall` says whose call it is.
- Answer `401` only for a bad token. A Keycloak outage is a `500`: assistants
  discard their login on a `401`.
- Each assistant is its own Keycloak client, with the `mcp-access` scope.

## Tools

- Shape tools by task, not by endpoint. Name them `verb_noun` in snake case.
- The description is the model's only documentation: say what the tool is
  for, the units and formats, and which tool provides the ids it takes. Write
  descriptions in English and the `title`, which users see, in pt-BR.
- Declare every tool with `@InvestFlowTool()`, never Nest's `@Tool()`: it
  checks what the method returns when compiling, answers errors safely, and
  logs the call without its input. Set `effect` truthfully; it is
  a hint to the assistant, so the API still enforces every rule.
- A method's parameter is a request class,
  `class OfferIdRequest extends ToolRequest({ ... }) {}`, which gives the tool
  its input schema. Write it in zod, not class-validator: assistants need the
  JSON Schema and each field's `describe()`, which class-validator lacks.
- Work the API finishes later goes through `PendingWorkWaiter`, with
  `pendingWorkAnswer()` as its output, never a loop in the tool. After a save
  use `answerAfterSaving()`, so a failed read does not look like a failed
  save and get repeated.
- Edits take the `revision` the model read; do not retry a `409`. Never retry
  a creation automatically. Require every field an omission would clear.
- Show a simulation's result through `SimulationResultReader`, which waits and
  adds a warning when it is not current.
- State the unit of every rate: a fraction (`"0.12"`), never a percentage.
- Leave out rows a question rarely needs, such as daily balances.

## Before finishing

- The tool was called on the local stack with a real Keycloak login.
- The tool's description, and the fields its schema reads, still match the
  API's answer. No build catches a renamed field.

## Tests

- Test a context's tools through its module with `ToolTestBench`
  (`@investflow/shared-mcp/testing`), which connects an MCP client over a fake
  API. Cover only what the tool decides, not pass-through fields.
- `app.module.spec.ts` covers sign-in, token exchange, and isolation between
  users; `investflow-tool.spec.ts` the rules every tool shares.
