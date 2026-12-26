# MCP Server

`apps/mcp` is an MCP (Model Context Protocol) server that lets an AI
assistant use InvestFlow on the signed-in user's behalf, in natural language
and from any device: read, simulate, compare, create, edit, and delete. It is
a service of its own that evolves together with the web app, not a feature of
the API. In production since `v1.0.0` (2026-12-22), at
`https://mcp.investflow.diogo-nb.com.br/mcp`.

It supports Claude on the web, desktop, and mobile, which share one
connector. Another assistant, such as ChatGPT, needs a Keycloak client of its
own. Out of scope: self-registration, MCP resources and prompts, and a chat
in the web app.

How tools are written is owned by the `investflow-mcp` skill, how the service
is deployed by [Production Deployment](./deployment.md), and its setup by the
[runbook](../../infra/dokploy/README.md#set-up-the-mcp-server).

## Decisions

Dated 2026-12-21.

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
  (standard token exchange) for one whose audience is `investflow-api`. The
  new token keeps the user's `sub`, also from an offline session, on Keycloak
  26.5 and on production's 26.8.1. All data scoping depends on it, so check
  it again when upgrading Keycloak.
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
  controller, and take request classes. It replaced a hand-written server.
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
  field therefore fails in the tool, not in the build; catching it earlier is
  in [API Contract Checks](../implementation/planned/api-contract-checks.md).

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
  ([Recalculation](./recalculation.md)). It normally becomes current by itself, but not after a
  change of calculation rules, and the API does not tell the two apart, so the answer says to read
  it again and, if nothing changed, to save the same values. Known limit: for the
  seconds before an offer or forecast that was fixed is recalculated, an
  `INVALID` still answers its earlier reason. Changes to a premise do not
  mark its simulations, so the API does not say the reason is outdated.
- **Notes say what a result rests on** (2026-12-23): the contract assumed for the
  IPCA, the values that are a forecast or held, a payment after the maturity, and
  the custody fee of any title that has one, with the exemption each simulation gets in
  full. A plan's totals do not say which titles they add, so there the plan tools'
  descriptions say it. They are apart from `warning`,
  which means the result is not current. A result with a `warning` has no notes: the
  API describes the current terms, and that result may come from others.
  `compare_simulations` warns when some current results follow a forecast, the market's or
  the user's.
- Edit tools take the `revision` the model read. A `409` tells it to read
  again; retrying automatically could override a change made elsewhere. A
  field the API clears when it is left out, such as a simulation's index values, is
  required.
- **What a simulation assumes of its index is one field (decided 2026-12-24).** `indexValues` is the
  market or a user's forecast, and null only for a fixed rate, so a call cannot send two of them.
  Opinions about the future go to `create_index_forecast`. The answer to an IPCA forecast that starts after the first unpublished month
  warns that the last published variation is repeated until then, and names the month to start from.
- **The market's forecast is read like a user's (decided 2026-12-24).** `list_index_forecasts` and `get_index_forecast` answer
  both, told apart by `origin`. `get_index_history` answers only published values, which no tool changes. Changing the market's answers
  `INDEX_FORECAST_READ_ONLY`, and the descriptions say to create a variation instead.
- What was saved but could not be read back is answered as `UNREADABLE`, not
  as an error, so the assistant does not create it twice.
- `list_index_values` answers a day without a published value, such as a
  weekend, with the last one before it, which saves a second call, and warns
  when the dates start before the first stored value, naming `get_index_history` for the CDI and the
  Selic, whose values start earlier. An IPCA month not published
  yet also answers the last one, whose `referenceDate` tells its month; the
  description says not to give it as the inflation of the month asked.
- **Units say how a value is written** (2026-12-23, after a trial with Claude
  Haiku). A fraction labelled `PERCENT` was read as a percentage, a hundred
  times too small, so units are named `FRACTION_…`. The instruction not to
  answer missing values from memory is in the warning, because in the tool's
  description alone it was ignored.
- Edit and delete tools are marked destructive. It is a hint for the assistant to
  ask for confirmation, not an enforcement.
- `AppError` codes, messages, and details are passed through. Creations are
  never retried automatically.
- **Fewer tools where a call is saved.** Duplicating an offer has no tool: the
  assistant reads it and creates the variation. `create_simulation` and
  `edit_simulation` save either an offer (`OFFER`) or the simulation's own terms
  (`OWN`) with the investment in one request. `get_simulation` returns `terms`,
  the followed `offer`, and the `basedOnOffer` for own terms when applicable.
  To turn own terms into an offer, use `create_offer` and then `edit_simulation`
  if the user wants the simulation to follow it. `create_investment_plan` takes
  the plan's simulations in the same request.
  `change_plan_simulations` is separate from `edit_investment_plan` because it
  needs no revision.
