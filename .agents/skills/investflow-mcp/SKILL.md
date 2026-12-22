---
name: investflow-mcp
description: Implement, review, or refactor InvestFlow's MCP server and its tools, through which AI assistants use InvestFlow on a user's behalf. Use whenever a change adds, renames, or changes a tool, its description, input, or answer; edits files under apps/mcp or libs/*/mcp; touches how assistants sign in, token exchange, or the MCP clients of the Keycloak realm; or changes a user capability of the API or web app that a tool exposes. Do not use for configuring third-party MCP servers in Claude Code.
---

# InvestFlow MCP

`apps/mcp` is a client of the HTTP API, a peer of `apps/web`. Decisions and
pending work are in `docs/implementation/planned/api-mcp-server.md`.

## Boundaries

- `apps/mcp` owns HTTP, authentication, token exchange, and which contexts'
  tools are served. Tools live in `libs/<context>/mcp`, feature-first, one
  `*.tool.ts` per tool, registered in the context's `*-tools.ts`.
- `libs/shared/mcp` holds what every context's tools need: `InvestFlowApi`,
  its errors, and `toolResult`. Nothing about one context goes there.
- Tools call the API through `InvestFlowApi` and hold no business rule. MCP
  projects never import a domain, application, or infrastructure project, not
  even a type; lint enforces it.
- API answers are `unknown`. A tool that reads fields parses only those with
  a loose zod schema and passes the rest on (tolerant reader); one that reads
  none passes the answer through.
- The server is not a Nest app and never imports `shared-infrastructure`,
  which would bring Prisma into a service without database access. Its
  variables are in `apps/mcp/src/app/server.config.ts`.
- It keeps no state between requests and does no work while idle.

## Authentication

- Accept only tokens whose audience is `investflow-mcp`, and never send one
  to the API: `ApiTokenExchange` swaps it for the same user's API token.
- Answer `401` only for a bad token. A Keycloak outage is a `500`: assistants
  discard their login on a `401`.
- Each assistant is its own Keycloak client, with the `mcp-access` scope.

## Tools

- Shape tools by task, not by endpoint. Name them `verb_noun` in snake case.
- The description is the model's only documentation: say what the tool is
  for, the units and formats, and which tool provides the ids it takes. Write
  descriptions in English and the `title`, which users see, in pt-BR.
- Set `readOnlyHint` or `destructiveHint` truthfully; they are hints, so the
  API still enforces every rule.
- Return through `toolResult`: it passes the API's expected errors on and
  hides everything else. Never put an unexpected error's message in an answer.
- Edits take the `revision` the model read; do not retry a `409`. Never retry
  a creation automatically.

## Before finishing

- The tool was called on the local stack with a real Keycloak login.
- The tool's description, and the fields its schema reads, still match the
  API's answer. No build catches a renamed field.

## Tests

Cover the server through `createMcpRequestHandler` with the MCP client, as
`mcp-request-handler.spec.ts` does. Test a tool alone only when it has logic
of its own.
