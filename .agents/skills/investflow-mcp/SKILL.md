---
name: investflow-mcp
description: Implement, review, or refactor InvestFlow's MCP server and its tools, through which AI assistants use InvestFlow on a user's behalf. Use whenever a change adds, renames, or changes a tool, its description, input, or answer; edits files under apps/mcp or libs/*/mcp; touches how assistants sign in, token exchange, or the MCP clients of the Keycloak realm; or changes a user capability of the API or web app that a tool exposes. Do not use for configuring third-party MCP servers in Claude Code.
---

# InvestFlow MCP

`apps/mcp` is a client of the HTTP API, a peer of `apps/web`. Decisions and
tool behavior are in `docs/architecture/mcp-server.md`.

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

- Name them `verb_noun` in snake case. Clients add the server's name, so no
  `investflow_` prefix.
- Declare every tool with `@InvestFlowTool()`, never Nest's `@Tool()`: it
  checks what the method returns when compiling, answers errors safely, and
  logs the call without its input. Set `effect` truthfully; it is
  a hint to the assistant, so the API still enforces every rule.
- A method's parameter is a request class,
  `class OfferIdRequest extends ToolRequest({ ... }) {}`, which gives the tool
  its input schema. Write it in zod, not class-validator: assistants need the
  JSON Schema and each field's `describe()`, which class-validator lacks.
- Input refuses fields it does not declare, so an assistant with older tools
  gets an error naming the field instead of an answer to another question. An
  object inside a request is a `z.strictObject()`, or `.strict()` when an
  answer shares it.
- Work the API finishes later goes through `PendingWorkWaiter`, with
  `pendingWorkAnswer()` as its output, never a loop in the tool. After a save
  use `answerAfterSaving()`, so a failed read does not look like a failed
  save and get repeated.
- Edits take the `revision` the model read; do not retry a `409`. Never retry
  a creation automatically. Require every field an omission would clear.
- Show a simulation's result through `SimulationResultReader`, which waits and
  adds a warning when it is not current.

## Writing for the model

The model sees only names, descriptions, input schemas, and answers. These
rules follow Anthropic's
[Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
and [Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools);
read them before designing a new group of tools.

- **One user question, as few calls as possible.** Shape tools by task, not by
  endpoint. When one call is always followed by another, merge them:
  `create_simulation` takes the terms and saves them itself. Keep reading,
  creating, and changing apart, because `effect` applies to the whole tool.
- **Describe when, not only what.** Aim for three or four sentences: what it
  answers, when to use it, when to use another tool instead (by name), and
  what to tell the user. If the model could do the work itself and get it
  wrong, say so, as `compare_simulations` does.
- **Describe every input field:** its unit and format, and every tool its id
  comes from. A rate is a fraction (`"0.12"`), never a percentage. Use enums
  and unions so an invalid combination cannot be sent.
- **Never rely on an output schema's `describe()`.** Clients may not show it to
  the model. Put what it must know in the description or in the answer, as a
  `warning` or `nextStep`.
- **Answer little.** Leave out rows a question rarely needs.
  Calculated values use `roundedAmount` and `roundedFraction`; use
  `amount` and `fraction` for values the model may send back. Pair every id
  with a name, and page every list that grows.
- **Errors say what to do next.** A code the model must react to is explained in
  the description of the tool that answers it.
- **`server-instructions.ts` says only how tools combine.** Not every client
  shows it, so a rule that must hold is also in the tool. Keep it short; it is
  sent with every conversation.
- Write descriptions in English and the `title`, which users see, in pt-BR.

## Before finishing

- The tool was called on the local stack with a real Keycloak login.
- The tool's description, and the fields its schema reads, still match the
  API's answer. No build catches a renamed field.
- A new or reshaped tool was tried with a real model, in the words a user would
  use and without naming the tool: check which tools it chose, what it sent,
  how many calls it took, and what it told the user. Use a cheap model and a
  temporary user, ask first because it spends the user's plan, and keep the
  scripts out of the repository.

## Tests

- Test a context's tools through its module with `ToolTestBench`
  (`@investflow/shared-mcp/testing`), which connects an MCP client over a fake
  API. Cover only what the tool decides, not pass-through fields.
- `app.module.spec.ts` covers sign-in, token exchange, and isolation between
  users; `investflow-tool.spec.ts` the rules every tool shares.
