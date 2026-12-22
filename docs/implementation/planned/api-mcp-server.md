# API MCP Server

> **Status: pending, approved 2026-12-21; steps 1 to 5 of "Delivery" are
> built, and step 7 waits for its manual part.** Delete this file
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
- **A Nest app on `@nestjs/mcp`** (2026-12-21), Nest's official package, so
  a feature's tools are the methods of one class, as endpoints are of a
  controller, and take request classes. It replaced the hand-written server
  of step 1.
- **zod for tool requests, class-validator for HTTP ones** (2026-12-21).
  Assistants are sent each input's JSON Schema with its descriptions, which
  `@nestjs/mcp` reads from zod; class-validator has none, so it would need
  another library and every field described twice. Moving the API to zod is
  possible on Nest 12, but gains nothing here.
- **One permission.** Signing in grants every tool. Separate read and write
  scopes would allow read-only access at the cost of step-up handling.
- **Hand-written, task-shaped tools** in each context's `libs/<context>/mcp`,
  feature-first like the `web` project; what every context's tools need is in
  `libs/shared/mcp`. Like `web`, they never import server internals: a tool
  checks at run time only the fields it reads (tolerant reader). A renamed
  field therefore fails in the tool, not in the build. A contracts project
  would catch it earlier; if one is added, it should serve the web app too.

## Tool behavior

- **Written for the model** (2026-12-22, after a trial with Claude Sonnet).
  A question such as "what would a 12% CDB return?" is one call, not two.
  Claude Code appears not to show output schemas to the model, so what it must
  know is in the description or in the answer (`warning`, `nextStep`). Server
  instructions say how the tools combine. Calculated amounts are rounded to
  cents and rates to six places; terms the user chose are never rounded,
  since edits send them back.
- **Asynchronous work has one shape.** A tool describes the work (what to
  read, and when it is done) and `PendingWorkWaiter` decides how to deliver
  it: it reads every second for up to 5 seconds, then answers `DONE`, or
  `PENDING` with the tool to call later. MCP tasks could replace the waiting
  there without touching a tool; the SDK still marks them experimental, and
  not every client supports them.
- A result that is not current always carries a warning
  ([Recalculation](../../architecture/recalculation.md)). Known limit: for the
  seconds before an offer or curve that was fixed is recalculated, an
  `INVALID` still answers its earlier reason. Changes to a premise do not
  mark its simulations, so the API does not say the reason is outdated.
- Edit tools take the `revision` the model read. A `409` tells it to read
  again; retrying automatically could override a change made elsewhere. They
  take every field, since the API clears an omitted curve.
- What was saved but could not be read back is answered as `UNREADABLE`, not
  as an error, so the assistant does not create it twice.
- `list_monthly_balances` leaves out the daily balances, which would fill the
  assistant's context.
- Edit and delete tools are marked destructive. It is a hint for the assistant to
  ask for confirmation, not an enforcement.
- `AppError` codes, messages, and details are passed through. Creations are
  never retried automatically.

## Delivery

1. **Sign-in end to end:** the local realm clients, `apps/mcp`, token
   exchange, and a first reading tool. Built. The exchanged token keeps
   the user's `sub`, also from an offline session, on Keycloak 26.5 and on
   production's 26.8.1; check it again when upgrading Keycloak, since all data
   scoping depends on it.
2. **Simulate:** listing, reading, creating, editing, and deleting simulations
   and offers, comparing simulations, their monthly balances, and the latest
   published CDI and Selic. Built.
3. **Curves:** listing, reading, creating, editing, and deleting them.
   Duplicating has no tool: the assistant reads a curve and creates the
   variation, in fewer calls. Built.
4. **Simulations with their own terms:** `create_simulation` and
   `edit_simulation` take an offer or terms, which they save first in a request
   of their own as the web app does, and `save_terms_as_offer` moves them to
   the catalog, named in the same request. Going back to the original offer or applying the terms to it
   takes `edit_simulation` and `edit_offer`. Built.
5. **Investment plans:** listing, reading with their totals, creating with
   their simulations in one request, editing, changing their simulations, and
   deleting. Changing the simulations is a tool of its own because it needs no
   revision. Built.
6. **Contracts project** shared by the API, the web app, and the tools, so a
   renamed field fails the build.
7. **Production:** the image, release workflow, and compose service are
   built, and were tested by running the compose file locally against Keycloak
   26.8.1. The DNS name, the realm clients, the Dokploy settings, and the
   connector are set up by hand, in
   [Set up the MCP server](../../../infra/dokploy/README.md#set-up-the-mcp-server).
   Claude can connect only once they are done.

Out of scope: self-registration, MCP resources and prompts, and a chat in the
web app.

## Done when

Claude on the web and on mobile can, as the signed-in user, create an offer,
simulate an investment in it, edit the offer, and read the recalculated
result; another user sees none of it. Tests cover a token with the wrong
audience, a failed exchange, a revision conflict, and a pending result.
