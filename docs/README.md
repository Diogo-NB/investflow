# Docs

Read the file a change needs, not the whole folder. Each file owns its topic;
other files link to it instead of repeating it.

## Product

Product docs are in pt-BR and in product language: general terms such as DDD, event, or database are fine; implementation terms (use case, consumer, port, transaction, library names) belong in Architecture or Implementation.

- [investment-simulator-prd.md](product/investment-simulator-prd.md): business rules, calculations, taxes, access. Read when: a change touches a business rule or calculation.
- [index-value-curves.md](product/index-value-curves.md): curve rules: intervals, conventions, coverage, BCB curves, the market's and the users' forecasts. Read when: a change touches curves, forecasts, or index values.
- [screens/app-shell.md](product/screens/app-shell.md): login, session, logout, shell behavior. Read when: changing the shell or authentication in the browser.
- [screens/simulations.md](product/screens/simulations.md): simulation list, workspace, and comparison behavior. Read when: changing a `/simulacoes` screen.
- [screens/offers.md](product/screens/offers.md): offer screens behavior. Read when: changing an `/ofertas` screen.
- [screens/curves.md](product/screens/curves.md): curve screens behavior. Read when: changing a `/curvas` screen.
- [screens/user-index-forecasts.md](product/screens/user-index-forecasts.md): behavior of the screens for a user's index forecasts. Read when: changing a `/previsoes` screen or "Minhas previsões".
- [screens/investment-plans.md](product/screens/investment-plans.md): investment plan screens behavior. Read when: changing a `/planos` screen.

## Implementation

What is built and what is pending, in English.

- [current-state.md](implementation/current-state.md): what is built, per area, and where it differs from the target model. Read when: checking whether something exists before planning or building on it.
- [planned/](implementation/planned/): one file per pending feature or postponed work, with its open decisions, scope, and done criteria; deleted once it ships. Today: [version-2.md](implementation/planned/version-2.md) (what 2.0.0 contains and its order; read it first), [user-index-forecasts.md](implementation/planned/user-index-forecasts.md), [investment-plan-report.md](implementation/planned/investment-plan-report.md), [curve-values-source-label.md](implementation/planned/curve-values-source-label.md), [fan-out-at-scale.md](implementation/planned/fan-out-at-scale.md), [api-contract-checks.md](implementation/planned/api-contract-checks.md), [production-hardening.md](implementation/planned/production-hardening.md), [home-overview-query.md](implementation/planned/home-overview-query.md), [fault-injection-experiments.md](implementation/planned/fault-injection-experiments.md), [market-news-links.md](implementation/planned/market-news-links.md), [payments-and-credit-titles.md](implementation/planned/payments-and-credit-titles.md), [unlisted-simulations.md](implementation/planned/unlisted-simulations.md), [curve-yearly-values.md](implementation/planned/curve-yearly-values.md), [return-above-inflation.md](implementation/planned/return-above-inflation.md), [break-even-rate.md](implementation/planned/break-even-rate.md). Read when: planning or starting that feature, or touching an area it names.

## Architecture

- [project-structure.md](architecture/project-structure.md): apps and libraries, runtime portability, layers, folder taxonomy, file naming, imports. Read when: adding a project, file, or folder, or changing composition.
- [queries.md](architecture/queries.md): query output contracts and screen-oriented queries (BFF). Read when: adding or changing a query handler or the data a screen reads.
- [recalculation.md](architecture/recalculation.md): mutable offers, curves, and users' forecasts, revisions, asynchronous calculation and recalculation. Read when: changing offers, curves, forecasts, simulations, or their calculation.
- [messaging.md](architecture/messaging.md): outbox, relay, poller, EventBridge, SQS FIFO, consumers, hosts. Read when: changing how events are recorded, published, routed, or consumed.
- [event-flow.md](architecture/event-flow.md): visual walkthrough of events and recalculation; the Event Catalog. Read when: adding or changing an event, or learning the flow.
- [mcp-server.md](architecture/mcp-server.md): how AI assistants use InvestFlow: sign-in, token exchange, and how the tools behave. Read when: changing `apps/mcp`, a tool, or adding an assistant.
- [deployment.md](architecture/deployment.md): production on the shared VPS: the compose service, migrations and post-migration scripts, images, releases and rollbacks, AWS credentials. Read when: changing the Dockerfiles, `infra/dokploy`, `infra/aws`, or the release workflows. Procedures are in the [runbook](../infra/dokploy/README.md).
- [frontend-patterns.md](architecture/frontend-patterns.md): frontend decisions, pinned stack, app structure, composition contract, configuration, browser verification, the business calendar. Read when: adding a dependency, project, route export, or form business rule, or before browser checks.

[`DESIGN.md`](../DESIGN.md) at the root owns the visual design tokens.
