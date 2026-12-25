# Frontend Patterns

Frontend decisions, the pinned stack, the app's structure and composition
contract, configuration, and verification. The coding rules (components,
state, data, routing, forms, styling, accessibility, tests) are owned by
`investflow-react`, with browser authentication in its
`references/authentication.md`.

## Decision and status

Decision dated 2026-10-10: the frontend is a React 19 + Vite 8 SPA built with
Nx. What is built, and the screen work still open, is in
`docs/implementation/current-state.md`. Each change keeps `pnpm check` green, and
API additions are recorded with the feature that needs them. Build features
from the recorded behavior in `docs/product/screens/` and design them as
idiomatic React; don't transliterate earlier implementations or their
structure.

## Stability policy

Use modern, mainstream React: stable, documented APIs and widely adopted
libraries only. Don't use canary or experimental React builds, `unstable_*` or
`experimental_*` APIs, React Server Components, React Router Framework or RSC
modes, or pre-1.0 and niche libraries. Adopting one of these needs a separate,
dated decision recorded in this guide. Vendored agent skills don't override
this policy.

## Stack and versions

Install the latest stable release of each line below and commit the lockfile.
Add a package together with its first consumer: TanStack Query, React Hook
Form, Zod, Base UI, and react-day-picker arrived with the simulation workspace.

| Concern                | Package                                                                      | Line (current at decision)        |
| ---------------------- | ---------------------------------------------------------------------------- | --------------------------------- |
| UI runtime             | `react`, `react-dom`                                                         | 19.x (19.3.0)                     |
| Build and dev server   | `vite`, `@vitejs/plugin-react`                                               | 8.x (8.3.4), 6.x (6.1.2)          |
| Nx integration         | `@nx/react`, `@nx/vite`                                                      | 22.6.3, matching the workspace Nx |
| Routing                | `react-router` (Data mode)                                                   | 8.x (8.4.0)                       |
| Server state           | `@tanstack/react-query`                                                      | 5.x                               |
| Forms                  | `react-hook-form`, `zod`, `@hookform/resolvers`                              | 7.x, 4.x, 5.x                     |
| Interaction primitives | `@base-ui/react`                                                             | 1.x                               |
| Calendar popup         | `react-day-picker`                                                           | latest stable major               |
| Charts                 | `recharts`, `react-is` (Recharts peer, on the React line)                    | 3.x (3.10.1), 19.x                |
| Styling                | `tailwindcss`, `@tailwindcss/vite`                                           | 4.x (keep installed line)         |
| Identity               | `keycloak-js`                                                                | 26.2.4 (keep)                     |
| Tests                  | `vitest`, `jsdom`, `@testing-library/react`                                  | 4.x (keep `^4.0.8`), keep, 16.x   |
| Lint                   | `eslint-plugin-react-hooks`, `eslint-plugin-react`, `eslint-plugin-jsx-a11y` | latest stable                     |

TypeScript `~5.9`, Node 24 (`.nvmrc`), pnpm 10, and Nx 22.6.3 stay. The
`@nx/vite` 22.6.3 peer range accepts Vite 8 and Vitest 4. Vitest 5 and Nx 23
aren't adopted.

Charts use Recharts (2026-10-11): stable, widely adopted, declarative SVG
components with a keyboard accessibility layer, covering the line, area, and
bar charts the product needs. It needs no stylesheet; charts take the design
tokens as props (`var(--color-accent)`), disable animation because it runs
in JS outside the reduced-motion rule, and keep a table or text with the exact
values beside them. Add a shared chart component only when a second chart
repeats the setup.

React Compiler 1.0 is stable, but its integration with `@vitejs/plugin-react` 6
goes through `@rolldown/plugin-babel`, which is pre-1.0. Under the stability
policy the compiler is deferred. Revisit when that integration is stable.

## App and ownership

InvestFlow's frontend is a client-rendered authenticated SPA. Opening `/`
requires Keycloak login and then shows a Portuguese welcome page, the
authenticated identity, and logout. Unmatched browser routes redirect to `/`.
The header links to each mounted context feature (`/simulacoes`, `/planos`,
`/ofertas`, and `/curvas`, which is also current on `/previsoes`); below its greeting, the welcome page renders the
context's home. The bounded context owns its
business requests and presentation.

```text
apps/web                          @nx/react Vite application
  src/main.tsx                    Keycloak startup, router, createRoot().render
  src/app/                        routes, shell, welcome, route error
  src/app/auth/                   session store (session.ts), React hooks

libs/investment-simulator/web     @nx/react library, bundled by the app
  routes/                         context route composition (public API)
  pagination/                     local generic pagination contract
  <plural-feature>/               e.g. offers or simulations
    feature/                      route components, feature hooks, orchestration
    api/                          fetch adapters and TanStack Query key factories
    models/                       transport and display types
    ui/ and utils/                only when useful
```

A component rendered in places of different widths, such as the simulation
filter bar on `/simulacoes` and in the investment plan picker dialog, lays
out with Tailwind container queries (`@container` and `@lg:`-style variants)
instead of viewport breakpoints, so each place gets the layout its width
fits.

Keep the app a thin composition root. A generic welcome page belongs there.
Business screens belong in one lazy-loaded web library per bounded context. The
context library isn't buildable: the app's Vite build bundles it, so it needs
no separate package output. Preserve the `scope:*`,
`platform:browser`, and `type:*` tags and the ESLint dependency boundaries.

Export composition contracts, normally a route factory, through `src/index.ts`.
That index is the only barrel. Inside a project, import files directly with
relative paths. Use workspace aliases between projects. Browser libraries
define their own HTTP types and never import server internals. InvestFlow has a
single frontend app: keep browser types, components, hooks, state, and
utilities in the app or the owning context web project. Don't extract reusable
frontend Nx libraries, including shared types, UI, data-access, state, or
utility libraries.

The frontend `PaginatedResult<Item>` belongs in
`libs/investment-simulator/web/src/lib/pagination/paginated-result.type.ts`
when that library is rebuilt, and is imported locally with `import type`. Keep it internal to the web project.
The backend has its own pagination interface in `shared-types`. Their wire
shapes match, but neither platform imports the other's contract.

Use the installed Nx generators (`@nx/react:application`, `@nx/react:library`,
`@nx/react:component`) with `bundler: vite`, `unitTestRunner: vitest`, and no
style files. Don't create a separate Vite or CRA workspace, install a global
CLI, or upgrade dependencies implicitly.

## Composition contract

The context library exports a route factory:

```ts
export function investmentSimulatorRoutes(deps: InvestmentSimulatorDeps): RouteObject[];

interface InvestmentSimulatorDeps {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  toasts: ToastManager<{ link?: { to: string; label: string } }>;
}
```

The app passes its bearer-attaching `authorizedFetch` and its toast manager
(see "Toasts"), and spreads the result into its shell routes. Right after login it also calls
`prefetchInvestmentSimulator(queryClient, deps)`, which starts the reads every
screen needs (the business calendar) without blocking the first render. The library also exports `investmentSimulatorSections`
(path, label, and canonical icon of each screen), which the app's header
renders, so the context owns how its sections are named and drawn, and
`investmentSimulatorHomeRoute(deps)`, a pathless route with the context's
lazy home as its index. The app nests it under its welcome page, which keeps
the greeting and renders the home through an `Outlet`. The factory returns top-level paths (`simulacoes`,
`planos`, `ofertas`, `curvas`, and `previsoes`), and each page module loads through route `lazy`. The library puts `deps` in its own internal
context, which its API adapters read. Features never import Keycloak or app
modules, and they use relative `/api` URLs.

The library also exports `latestPublishedIndexValuesElement(deps)`, which the
app passes to its welcome page as `aside`, beside the greeting. Decided
2026-11-04: the home's strip and the forms' rate hint live in
`libs/investment-simulator/web`, reading
`/api/market-data/published-index-values/latest` through one adapter with their
own transport types. A `libs/market-data/web` project would own them more
strictly, but would duplicate the request and formatting helpers, since frontend
libraries are never shared, for one read of five numbers. Revisit if market
data gets screens of its own.

## Toasts

Decided 2026-10-27 with investment plans: a toast reports the outcome of something that
already happened and may offer one follow-up action, without blocking the
page (a new simulation offered to the plan it was started from).

- One manager, `Toast.createToastManager()` from `@base-ui/react/toast`,
  created in `main.tsx`. `Toast.Provider` wraps the router there with a
  10-second timeout. The shell renders the viewport once (`AppToasts`), inside
  the router so a toast's link works and outside the routes so a toast
  outlives the page that raised it.
- Contexts reach the manager through their deps (`useToasts()`), never by
  importing the app. A context sets the title, the description, `type`
  (`loading` holds the toast open, `error` colors the description), the
  action through `actionProps`, and `data.link`, which the viewport renders
  as a router `Link` (so "Ver plano" is a real link). An action updates its
  own toast in place with `update`.
- Base UI pauses the timers while the pointer or focus is in the viewport
  (F6 reaches it), announces toasts in a polite live region, and lets them be
  swiped or closed. Styling follows `DESIGN.md`: an edged surface with no
  shadow, full width below 640px and 24rem bottom-right above, reduced motion
  respected.
- A toast is never the only path to its action (WCAG 2.2.1): whatever it
  offers stays available on a screen. Errors that need input stay in the
  page, beside what caused them.

## Screen mechanics

The screen files in `docs/product/screens/` describe what the user sees, in
pt-BR. How the screens do it lives here.

- **Authentication:** nothing authenticated renders before Keycloak confirms a
  session, through Authorization Code + PKCE S256. Login returns to the
  requested path and query, without the fragment. When the access token
  expires, users active in the last 30 minutes (pointer, touch, key, click,
  or scroll) are refreshed silently; inactive users, and users whose refresh
  fails, are logged out to the app origin. The identity shown is the first
  non-blank string claim among `name`, `preferred_username`, and `email`,
  and follows token refreshes. Only relative `/api` and `/api/...` requests
  carry the bearer, refreshed first. Provider error details are never shown.
- **Routes:** each page module loads through route `lazy`, and confirmation
  dialogs load on demand. Each navigation moves focus to the main landmark
  without scrolling.
- **Lists in the URL:** list filters, sort, page, and selection are URL
  parameters under the API's names (`q`, `offerId`, `curveId`, `forecastId`, `titleType`,
  `remunerationKind`, `calculationStatus`, `origin`, `index`, `sort`,
  `page`, and `comparar` for the comparison selection), carried to detail and
  editor links and back. An invalid value, a malformed page, or a page past
  the last one is corrected by navigating with `replace`; the selection also
  changes with `replace`. Obsolete reads are canceled. A search is trimmed,
  up to 100 characters. The investment plan picker holds the same filter bar
  in memory instead of the URL.
- **Editors:** an editor initializes once from one snapshot. Create and edit
  are separate requests; the edit (`PATCH`) sends the revision it was loaded
  or last saved at and only the changed fields (curve intervals compared after
  the same conversion and ordering, so retyping a value identically changes
  nothing). A revision conflict (`409`) keeps the user's input until they
  reload. A successful save clears the dirty baseline before redirecting to a
  fresh detail read, and a failed read after a save is a read failure, not
  permission to repeat the write. Unsaved edits are guarded by `useBlocker`
  and `beforeunload`. The impact notice counts the user's simulations from
  the total of the simulation list filtered by `offerId`, `curveId`, or `forecastId`, the
  same read as the details' "Simulações com…" block (first page, 20 per
  page).
- **Editor forms:** every editor uses `EditForm`, whose buttons and links do not take the
  focus when pressed. Fields are validated on blur, and an error that appears or
  disappears moves the buttons below it, which could lose the click.
- **Decimals and dates:** pure helpers shift decimal strings to convert
  percentages and fractions, rejecting zero, invalid input, and values outside
  `Decimal(65,30)` storage. Calendar validation and `dd/mm/aaaa` display never
  construct local-time instants. `BusinessDateField` (in the library's
  `business-calendar/` folder) bounds its picker with the business calendar
  (see below).
- **Curve rows:** the contiguous-row operations are pure functions in
  `curve-form.ts`, tested without React. After rows are added, split,
  removed, or restored, only the rules between rows and the fields already in
  error are re-checked.
- **Simulation reads:** the workspace reads the options query (title types,
  remuneration kinds with their index, visible offers with their origin and
  calculability, visible curves with their origin and coverage, and the market's and the user's forecasts), the
  workspace query (references, investment, status with any reason, remaining
  term, and the last successful result with its return rates and inputs), and
  the monthly balances of the current result; the list and the comparison
  have their own queries (see [Queries](./queries.md)). The list's offer and
  forecast filters reuse the options query, which refetches when the window gets focus, so a forecast
  created in another tab is there on return.
- **Polling:** a simulation's page polls its workspace query about every 3
  seconds whatever the status; TanStack Query pauses it while the tab is
  hidden and refetches on focus. A refetch updates the status and result
  panels, never the form: the editor is keyed by the simulation and each
  reload, not by revision. The monthly balances query includes the result's
  `calculatedAt` in its key, so it refetches once per new result. The
  comparison polls every 3 seconds only while a simulation is calculating;
  the plan list, a plan, and its members poll while any member is
  calculating. The plan's totals come from the plan read itself, so its
  polling refreshes them.
- **Server-computed facts:** the remaining term (phase, calendar days, and
  their years, months, and days, on today's UTC date), missing coverage
  ranges, tax rates, tables, and formula strings, return rates, plan statuses
  and totals, and the comparison ranking come from the API; the browser only
  phrases them (see [Queries](./queries.md)).

## Configuration

Keep typed, committed environment modules for development and production. They
contain only public Keycloak settings. `environments/environment.ts` selects
one through Vite's mode (`import.meta.env.MODE`), which is replaced at build
time, not fetched at runtime. `nx build web` uses the production mode and
`--configuration=development` the development mode. The production URL is a placeholder until deployment supplies
the real endpoint, so configuration changes require a rebuild. Don't introduce
runtime configuration loading without a concrete deployment need and a new
architecture decision. The Vite dev server proxies `/api` to
`http://localhost:3000`. Production hosting must route `/api` to the API and
serve the SPA entrypoint for browser routes.

## Testing and verification

Unit tests follow the state-first policy in `investflow-react`.

Typecheck, lint, builds, and browser checks validate presentation. The
commands a frontend change runs before it is done are in "Done means" in
`AGENTS.md`. In the browser, check local Keycloak login, reload, logout,
failure/retry, keyboard focus, responsive reflow (320–1440px, 200% zoom),
reduced motion, and axe A/AA. Add an E2E project only for a demonstrated
critical product journey. The workspace includes none. Browser and API
checks use dedicated test records; they don't reset local databases or change
Keycloak accounts.

The baseline excludes SSR and RSC, React Router Framework mode, service
workers, micro-frontends, OpenAPI generation, a global state library, and a
separate design-system library. Introducing one requires a concrete need and
approval of the architecture change.

## Business rules and the business calendar

Decision dated 2026-10-13. The API keeps the final say over every business
rule, because other clients, the seed, and imports write through it. A form
repeats a small rule set only for instant feedback, with the API's messages,
and still shows the API's answer when they disagree. Editing conveniences
that are not rules, such as keeping curve rows contiguous, live only in the
frontend as pure, tested functions. Browser code never imports server
libraries.

The business calendar stays in the API, the only source of holidays
(decision 2026-10-14). The page accepts dates within the current year ± 100
(`acceptedYears`, a limit of the page alone, since its calendars and checks
cannot cover every year; the API accepts any date).
`GET business-calendar?fromYear=&toYear=` returns the holidays that fall on
weekdays in those years; the browser treats Saturday and Sunday as
non-business. Date fields outside the curve editor (offer maturity,
simulation investment date) reject typed dates outside those years with the
same message. The app starts this read right after login
(`prefetchInvestmentSimulator`), it lasts the session (the response is
`Cache-Control: private, max-age=86400` with Express's body-hash `ETag`, so
later sessions within a day skip the request and later ones revalidate with a
`304`; a holiday rule change reaches browsers within a day), and
`useBusinessCalendar()` turns it into a synchronous `BusinessCalendar`: no
screen reasons about years being loaded. Screens that need it (the curve
editor) wait for it with their own loading and retry states, and every
business date field bounds its picker to the accepted years.
