# Production Hardening

> **Status: postponed.** Left out of the first production deployment
> (2026-10-31) to keep it small; each item stands alone. Revisit an item
> when its trigger below happens, and delete this file once none remains.

The deployment these build on is in
[Production Deployment](../../architecture/deployment.md).

## Scope

- **Integration tests on pull requests.** CI runs the `pnpm check` targets only;
  `pnpm check:integration` needs PostgreSQL and Floci as job services, and
  Keycloak for the realm. That leaves the migrations untested in CI too. Kept as a
  tradeoff for [Version 2.0.0](./version-2.md) (decided 2026-12-24): it would add their cost to
  every pull request, and they run locally before each one and on a restored copy of production before that
  release. Revisit when a regression reaches `main` that the
  integration tests would have caught.
- **IAM Roles Anywhere** instead of the `investflow-api` access key: a
  certificate from a self-managed CA, exchanged for one-hour credentials by
  AWS's signing helper in the API image. Revisit if the key's IP restriction
  stops being enough, such as when the API runs on several servers.
- **A `staging` environment**, a second Dokploy environment and AWS stack
  that a release deploys to before production. Revisit when changes need
  testing on real infrastructure before users see them; it also needs room
  in the VPS memory budget.
- **A Content Security Policy** in `apps/web/nginx.conf`, allowing the site
  itself and `auth.diogo-nb.com.br` for the Keycloak login.
- **Publishing independent of the API.** Hosts without `OutboxModule` rely on
  the API to publish their events; the reasoning and triggers are in "Hosts"
  in [Messaging Transport](../../architecture/messaging.md).

## Done when

Each item is either built and recorded in the deployment doc or dropped
with its reason.
