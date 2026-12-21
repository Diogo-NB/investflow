# API MCP Server

> **Status: pending, approved 2026-12-21; step 1 of "Delivery" is
> built locally, not deployed.** Delete this file
> once it ships and its outcome is in [Current State](../current-state.md).

An MCP (Model Context Protocol) server that lets an AI assistant use
InvestFlow on the signed-in user's behalf, in natural language and from any
device: read, simulate, compare, create, edit, and delete. It is a service of
its own that evolves together with the web app, not a feature of the API.

The first release supports Claude on the web, desktop, and mobile, which
share one connector. Claude Code, ChatGPT, and Codex come later.

## Decisions (2026-12-21)

- **A client of the HTTP API.** `apps/mcp` calls the API as `apps/web` does,
  so validation, per-user scoping, transactions, and event publishing stay
  there. Importing the context modules instead would need less code, but
  would give an internet-facing service the database credentials and leave
  its events to the API's poller.
- **Remote and stateless.** Claude connects from Anthropic's cloud, not from
  the user's device, so the server must be public. It serves Streamable HTTP
  with a new server object per request and does no work while idle.
- **Token exchange.** The MCP specification forbids passing the client's
  token to an upstream API. Assistants get a token whose audience is the
  confidential client `investflow-mcp`, which exchanges it at Keycloak
  (standard token exchange) for one whose audience is `investflow-api`.
- **One pre-registered Keycloak client per assistant**, starting with
  `investflow-mcp-claude` (redirect URI
  `https://claude.ai/api/mcp/auth_callback`), so each is revoked alone. The
  assistants are few and known. Client ID Metadata Documents, which let
  unknown assistants connect, are experimental in Keycloak; revisit them if
  the server opens to assistants we do not register.
- **Long-lived sessions.** Assistant clients may request `offline_access`;
  otherwise the realm's idle timeout would force frequent logins.
- **One permission.** Signing in grants every tool. Separate read and write
  scopes would allow read-only access at the cost of step-up handling.
- **Hand-written, task-shaped tools** in `libs/investment-simulator/mcp`,
  feature-first like the `web` project; what every context's tools need is in
  `libs/shared/mcp`. Like `web`, they never import server internals: a tool
  checks at run time only the fields it reads (tolerant reader). A renamed
  field therefore fails in the tool, not in the build. A contracts project
  would catch it earlier; if one is added, it should serve the web app too.

## Tool behavior

- Simulation tools wait up to 15 seconds for a pending calculation, then
  return the result marked provisional; they never present a stale result as
  current ([Recalculation](../../architecture/recalculation.md)).
- Edit tools take the `revision` the model read. A `409` tells it to read
  again; retrying automatically could override a change made elsewhere.
- Delete tools are marked destructive. It is a hint for the assistant to ask
  for confirmation, not an enforcement.
- `AppError` codes, messages, and details are passed through. Creations are
  never retried automatically.

## Delivery

1. **Sign-in end to end:** the local realm clients, `apps/mcp`, token
   exchange, and `get_simulation_options`. Built. The exchanged token keeps
   the user's `sub`, also from an offline session, on Keycloak 26.5; check it
   again on production's version, since all data scoping depends on it.
2. **Simulate:** the simulation and comparison tools, and listing, reading,
   and creating offers.
3. **Production:** image, release workflow, compose service,
   `mcp.investflow.diogo-nb.com.br`, and the production realm clients.
   Claude can connect only from here on; until then an MCP client on the
   local stack tests the server.
4. **The rest:** editing and deleting offers, curves, and investment plans.

Out of scope: self-registration, MCP resources and prompts, and a chat in the
web app.

## Done when

Claude on the web and on mobile can, as the signed-in user, create an offer,
simulate an investment in it, edit the offer, and read the recalculated
result; another user sees none of it. Tests cover a token with the wrong
audience, a failed exchange, a revision conflict, and a pending result.
