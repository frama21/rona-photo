# Contributing to RONA

Thanks for looking at contributing. This guide covers project structure, adding a feature slice,
adding a UI component, updating an AI model, and the gotchas that aren't obvious from the code
alone (SRS-ARC-016). It's kept in sync with the code in the same change that changes the code
(SRS-ARC-018) — if you find it wrong, that's a bug, fix it alongside whatever you were actually doing.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Project Structure](#2-project-structure)
3. [Development Workflow](#3-development-workflow)
4. [Adding a Feature](#4-adding-a-feature)
5. [Adding a UI Component](#5-adding-a-ui-component)
6. [Adding a Store Slice](#6-adding-a-store-slice)
7. [Updating an AI Model](#7-updating-an-ai-model)
8. [Testing](#8-testing)
9. [Common Patterns](#9-common-patterns)
10. [Gotchas](#10-gotchas)

---

## 1. Getting Started

### 1.1 Prerequisites

- **Node.js ≥ 22.23.4** (`engines` in `package.json`): the tools and scripts run on it on your machine
- **bun ≥ 1.5.0** (`packageManager` in `package.json` pins the exact version). Its settings live in `package.json`:
  `overrides` for security pins, and `trustedDependencies`, the only dependencies whose install script runs (just
  `lefthook`, which installs the git hook). A new dependency that needs its script stays blocked until someone decides
  and lists it there (`bun pm untrusted` shows what was blocked).
- **Chrome/Edge 120+** recommended for development (File System Access API); Firefox/Safari fall back to an OPFS-backed project instead of a real folder

### 1.2 Install and run

```bash
git clone <this repo>
cd rona
bun install
bun run dev           # Vite dev server + LAN URL (Network) — COOP/COEP headers are already configured for WASM
```

`cp .env.example .env.local` if you need to override a `VITE_*` variable (`VITE_MODELS_BASE_URL`,
`VITE_MAX_CATALOG_SIZE`) — the checked-in defaults work for normal development. Docker Compose reads `.env` (ports,
`APP_COMMIT`, and the SonarQube ports); `sonarqube/.env` holds `SONAR_TOKEN` (`bun run sonar:setup` creates it); keep secrets there, never in a committed file.

Prefer containers? `docker compose --profile development up app-dev` runs the dev server, and
`docker compose --profile development run --rm tools <command>` runs a command (for example `bun run test`) in the same
Linux image (bun is the runtime there; no Node). The
WASM toolchains and SonarQube are services of the same profile (README §Docker).

### 1.3 Scripts you'll actually run day to day

| Script                                     | What it does                                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`                              | Vite dev server                                                                                                                                                                 |
| `bun run build`                            | Type-check (`bun check`) + production build + PWA assets + the MCP launcher (`dist/mcp`)                                                                                        |
| `bun run preview`                          | Serve the production build locally (needed for anything behind `bun run test:pwa`)                                                                                              |
| `bun run test`                             | `bun test` unit and integration tests                                                                                                                                           |
| `bun run test:watch`                       | `bun test --watch`                                                                                                                                                              |
| `bun run lint` / `lint:fix`                | oxlint (`.oxlintrc.json`, local rules in `oxlint/`), incl. the layer and module boundary rules ([§2](#2-project-structure))                                                     |
| `bun run typecheck`                        | `bun check --no-script -b` (app, core, node and MCP projects)                                                                                                                   |
| `bun run format`                           | `bun fmt` (`[fmt]` in `bunfig.toml`) + CSS custom property quotes                                                                                                               |
| `bun run check`                            | All the guard scripts: forbidden deps, import cycles, source layout, one kind per file, tokens, i18n, models, contrast, file size, traceability, guard and lint-rule self-tests |
| `bun run ci`                               | `lint && typecheck && test:coverage && check:coverage && check && build && check:dist && check:size` — the whole local quality gate                                             |
| `bun run test:golden`                      | Golden-image render tests (Chromium + SwiftShader, deterministic)                                                                                                               |
| `bun run test:headless`                    | The engine without React: import, preset, undo and export through `core`'s doors                                                                                                |
| `bun run test:flows`                       | Playwright user-journey tests on the dev server                                                                                                                                 |
| `bun run test:pwa`                         | Offline + zero-egress + Trusted Types trial, on the production build                                                                                                            |
| `bun audit` / `bun run sbom`               | Dependency vulnerability check / generate a CycloneDX SBOM                                                                                                                      |
| `bun run models:manifest` / `check:models` | Recompute an AI model's size/hash/version / verify the manifest matches                                                                                                         |
| `bun run sonar`                            | Run `test:coverage`, start SonarQube (Docker) and scan; results on http://localhost:9000 (first run `bun run sonar:setup`; see `sonarqube/README.md`)                           |

Run `bun run ci` before you consider anything done — it's the whole quality gate, and it only
runs locally (there is no CI service configured for this repo; see `docs/PRD.md` A-15).

---

## 2. Project Structure

RONA has four top-level folders under `src/` plus `src/test/` (ADR-0020, ADR-0053). You import across them only with the `@/`
alias; relative imports are for files inside the same folder.

```
src/
├── app/        # Orchestrator + all global config: main.tsx, App.tsx, services/ (init, pwa, …), providers/,
│               #   router/ (wouter: paths.ts, collects features/*/routes.ts, route-sync, guards, layouts/ = AppShell),
│               #   modals/ (ModalHost; collects features/*/index.ts), stores/ (app-wide state only: one zustand store, one file per slice,
│               #   persistence/), config/, i18n/ (merges every locales/ part), styles/, tests/
├── features/   # One folder per feature. Routes: welcome, library, develop. Modals: settings, import, export,
│               #   diagnostics, shortcuts-help, enhance, preset-sync, suite-workflow.
├── core/       # Headless engine (ADR-0058): edit, render, export, project, ai (each behind its index.ts), entities/
│               #   (data model + trust-boundary guards), codecs, color, storage, workers, helpers. Checked alone by
│               #   tsconfig.core.json. Each module holds its own tests/.
└── shared/     # Code used by two or more features: components/ (ui/ primitives + complex components),
                #   hooks/, helpers/, i18n/ (runtime), locales/ (shared words).
└── test/       # setup, factories, browser fakes, compat oracle (frozen v1.3.0 hydrate + snapshots), fixtures, fuzz
mcp/            # the MCP server for any AI agent (Node, stdio, outside src: never in the app bundle); its tests are mcp/tests
e2e/            # cross-cutting Playwright suites (a feature's own specs live in src/features/<x>/tests/e2e-test/)
design-system/  # read-only copy of the creative-suite design-system guide (ADR-0037). Not imported by the app and
                #   excluded from lint, format and Tailwind. Never edit it here: change the source in the workspace
                #   root, then run `node design-system/scripts/sync.mjs --only rona-photo` from the workspace root.
```

Import rules (custom oxlint rules `rona/element-types`, `rona/entry-point`, `rona/no-deep-import`, `rona/no-export-all`, `rona/filename-convention`, `rona/max-lines`, `rona/locales-import`, `rona/core-door`, `rona/no-bundler-syntax`; `oxlint/` + `.oxlintrc.json`; `bun run test:lint` tests them):

| From                          | May import                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| `app/`                        | everything; a feature only through its `routes.ts` / `index.ts` (and `locales/*`, `src/app/i18n` only) |
| `app/stores`, `app/config`    | `core`, `shared` (never a feature)                                                                     |
| `features/<f>`                | itself, `app/stores`, `app/config`, `app/router/paths`, `core`, `shared`                               |
| `core/`                       | `core` (the data model is `core/entities`)                                                             |
| `shared/components/ui` (etc.) | `shared` only (pure primitives: props, no store, no core)                                              |
| `shared/components/<complex>` | `shared`, `core`, `app/stores` (a complex component may use the global store)                          |
| `shared/` (rest)              | `shared`, `core`                                                                                       |

**The engine's doors.** Outside `core`, `edit`, `render`, `export`, `project` and `ai` are imported only through
`@/core/<engine>` (`rona/core-door`; a dynamic `import()` of a file stays allowed for code splitting), and `core`'s
general helpers come through `@/shared/helpers`. The data model, codecs, color, storage and types have no door.
`bun run test:headless` proves the engine works with no React and no app code on the page.

The app's stores, services and persistence are wiring: they read the store, word errors, show progress and hand the
engine what it needs. Previews and caches live in `core/render`; the export queue and targets in `core/export`; AI
inference and the model store in `core/ai`; the edit journal, the save queue with its cross-tab project lock and
version check, the shared catalog, open, save and import in `core/project`.

Features never import each other. They talk through `app/stores`, by opening a modal with `ui.openModal(id)`, or
through the typed events in `shared/events` (`images-changed`, `image-replaced`, `images-removed`, `shortcut`, `back`).
Every feature has the same shape:

```
features/my-feature/
├── routes.ts       # page features: `export const routes: RouteEntry[]` (collected by app/router)
├── index.ts        # modal features: `export const modal: ModalEntry` (collected by app/modals)
├── README.md       # public API, structure, dependencies, tests, how to remove it (template in §4.1)
├── pages/MyFeaturePage.tsx   # the page (or the modal's dialog), composition only; pages/index.ts
├── components/     # its components (PascalCase files; a complex one gets a PascalCase folder with an index.ts)
├── constants/ types/ helpers/ hooks/ services/ stores/   # x.constants.ts, x.types.ts, x.helpers.ts, hooks/useX.ts, x.service.ts, x.store.ts
├── locales/en.ts, locales/id.ts   # the keys only this feature uses
└── tests/
    ├── unit-test/<kind>/        # mirrors the kind folders (helpers/, stores/, components/, …)
    ├── integration-test/        # several units together
    └── e2e-test/                # this feature's Playwright specs
```

Every kind folder and every component folder has an `index.ts` that names its exports one by one (`export { a } from "./a.helpers"`;
`export *` is a lint error). `src/features/diagnostics/` is a good small reference.

**Barrels and imports.** From outside a folder, import its barrel (`@/shared/helpers`, `../components`), never a file inside
(`rona/no-deep-import`: any folder with an `index.ts` is an entry; an `index.ts` may name files in its own subtree).
Imports stay direct where a barrel would hurt: files in the same folder, anything a worker reaches, lazy pages and
dynamic `import()`, and a name clash between two barrels. 189 older deep imports are listed in
`oxlint/deep-import-baseline.json`; `bun scripts/deep-import-baseline.ts` rewrites it and refuses new entries.
`bun scripts/barrels.ts --no-areas` regenerates the kind-folder barrels and rewrites deep imports to the nearest one.
Where two folders would import each other through barrels, break the cycle with a port (`preview-loader` reaches
thumbnails through a thumbnail port); `bun run check:cycles` stays at 0.

**One kind per file** (ADR-0021, `bun run check:separation`, baseline 0). Every unit (a feature, a component folder, a
core area, a shared area) keeps its declarations in kind folders:

| Kind      | File                       | Holds                                                                        |
| --------- | -------------------------- | ---------------------------------------------------------------------------- |
| view      | `pages/XPage.tsx`          | **Composition only:** JSX placing components. No hooks, handlers, functions. |
| component | `components/…/Name.tsx`    | Components (the UI logic; may call hooks)                                    |
| constants | `constants/x.constants.ts` | `const` values and tables                                                    |
| types     | `types/x.types.ts`         | `type` / `interface` only, component props included                          |
| helpers   | `helpers/x.helpers.ts`     | Pure functions                                                               |
| hooks     | `hooks/useX.ts`            | React hooks                                                                  |
| services  | `services/x.service.ts`    | Classes, facades, I/O, module-level state and its setup                      |
| stores    | `stores/x.store.ts`        | `zustand/vanilla` stores, bound to React with `bindStore`                    |

`index.ts`, `routes.ts`, `locales/{en,id}.ts`, `*.config.ts`, `*.worker.ts`, `*.d.ts`, `app/router/paths.ts` and tests
keep their own role. `rona/filename-convention` checks the names: PascalCase for component files and for component folders that have a same-named entry, `kebab-case` plus the kind suffix elsewhere. `rona/max-lines` caps a file at 300 lines (a page at 120; `PENDING` in `oxlint/structure.config.ts`, the list of files still to split, is empty). `bun scripts/split.ts <file>` moves misplaced declarations and rewrites their importers.

**Store ownership.** `app/stores` holds app-wide state only (project, catalog, status, ui, and the persisted
preferences in `rona-store`). State only one feature reads lives in that feature's `stores/` and is never persisted —
Develop's editing session (`editor.store.ts`), each screen's UI state, each modal's dialog state. A modal page
composes `shared/components/ModalFrame` with its own header and body.

---

## 3. Development Workflow

### 3.1 Branching and commits

**Short-lived branches, `main` as the release line.** Work happens on `develop` or a short-lived branch (such as
`app/chore`) and reaches `main` through a pull request. Flags (feature gates, env vars) cover anything that has to land
before it's finished.

Commit messages follow **Conventional Commits** (`type(scope): subject`), matching this repo's own
history:

```
feat(export): default omits GPS even in "All" mode, explicit warned opt-in
fix(masks): cap the number of masks a sidecar can declare
docs(security): correct three ASVS rows that claimed a control not yet shipped
test(security): parser fuzz/property coverage for TIFF, XMP, LUT, presets, masks
chore(deps): clean bun audit via overrides
```

Types in use: `feat`, `fix`, `docs`, `test`, `chore`, `perf`, `refactor`. Scope is usually the
feature or concern touched. No attribution footers.

### 3.2 Before opening a PR

- `bun run ci` green. The lefthook pre-commit hook only lints and format-checks the staged files and type-checks;
  it runs no tests.
- If you touched a structural path (new feature, new cross-feature edge, a locked decision), add
  or update an ADR in the project's decision log (kept outside this repository) and the docs it affects. `bun run check:adr` (SRS-ARC-018)
  diffs your branch against `main` and flags a structural change with no `docs/`/README touch in
  the same diff — run it before opening the PR, not as a CI gate (it's a reviewer aid, not a hard
  block: some structural diffs genuinely don't need a new ADR, and the script can't judge that).
- If you touched a security-relevant control, keep `docs/Security.md` in sync in the same PR.
- `bun run sonar` stays at **0 issues**. Fix a finding in code; when a rule is genuinely wrong for the case (an ARIA
  role on a canvas or drawing surface, a deliberate wait in a perf test, `!(x > 0)` kept to reject NaN), put
  `// NOSONAR: <reason>` on the exact line Sonar reports — in JSX that is the opening-tag line (`<div // NOSONAR: …`).
- New or changed functions carry a JSDoc comment (oxlint `jsdoc` plus the custom `rona/require-jsdoc`, `rona/require-param`, `rona/require-returns`, `rona/check-param-names`; any report fails `bun run lint`, in `src/` and `scripts/`):
  a description, `@param` for each parameter and `@returns` when it returns a value. Leave types
  to TypeScript; don't repeat them as `{type}`. React components (PascalCase) and inline callbacks
  and test files are exempt.

  ```ts
  /**
   * Scales a crop rectangle from preview to full-resolution pixels.
   * @param rect - Crop in preview pixels.
   * @param scale - Full-resolution width divided by preview width.
   * @returns The same crop in full-resolution pixels.
   */
  export function scaleCrop(rect: Rect, scale: number): Rect {
  ```

---

## 4. Adding a Feature

1. **Create the folder** `src/features/<name>/` with `pages/<Name>Page.tsx` (+ `pages/index.ts`) and `routes.ts` (a page) or
   `index.ts` (a modal); `bun run check:layout` fails without an entry. Keep the page composition only (120 lines at most).
2. **Write logic in `helpers/`** as pure, exported functions first; they are the cheapest to unit-test. Reach for `hooks/`
   or `services/` only once something needs React lifecycle or I/O. Give each kind folder and each component folder an
   `index.ts` with named exports.
3. **Export the entry**: `routes.ts` exports `routes` (`{ path, view, page, navbarActions? }`, `path` from `PATTERNS` in
   `@/app/router/paths`; `assertUniquePaths` rejects a duplicate path); `index.ts` exports a
   modal (`{ id, page, preload?, keepMounted? }`, with the id added to `ModalId` in `app/stores/types/stores.types.ts`). Nothing
   outside the feature may import past `routes.ts` / `index.ts`; `rona/entry-point` rejects it.
4. **Register it:** nothing. `app/router` collects every `/src/features/*/routes.ts` and `app/modals` every
   `/src/features/*/index.ts` that exports `modal` (`src/app/modals/constants/modal-host.constants.ts`) and registers the
   ids (`registerModals` / `hasModal` in `app/stores`), so a menu item that opens a modal is hidden when its feature is
   removed. Each route renders inside `RouteErrorBoundary` (DS `EmptyState`, "Try again", or "Reload" after a failed
   chunk load). `bun scripts/check-feature-removal.ts <feature>` copies the repo, deletes the feature and runs
   typecheck, lint, cycles, i18n and tests (heavy: run it alone).
5. **Add its messages** in `locales/en.ts` + `locales/id.ts` (keys only this feature uses). Nothing to register:
   `src/app/i18n/catalogues/{en,id}.ts` find every `locales/` part by glob.
6. **Put tests** under `tests/` (see [§8](#8-testing)) and **write the README** below.

Code starts inside a feature. It moves to `shared/` only once a second feature actually uses it.

### 4.1 Feature README template

Each feature has a `README.md` at its root with these headings (keep it short; link ADRs instead of repeating them):

```md
# <feature>

One sentence: what the user gets.

## Public API

What `routes.ts` / `index.ts` exports (the `routes` or the `modal`), and anything else other code may import.

## Structure

The kind folders it uses and the main files in them.

## Dependencies

What it imports from `app/stores`, `app/config`, `core`, `shared`, and the events or modals it uses.

## Tests

Where its unit, integration and e2e tests are and how to run them.

## Removing this feature

What to delete, and what else must change (normally nothing); the result of `check:feature-removal`.
```

---

## 5. Adding a UI Component

- Compose from `@/shared/components/ui` primitives (Base UI-backed: `Button`, `Dialog`, `Select`, `Switch`, …)
  rather than reaching for a new dependency — check `src/shared/components/ui/index.ts` before writing a
  primitive from scratch.
- `Button` follows the design guide (ADR-0040): `variant` (`elevated`, `flat`, `tonal`, `outlined` default, `text`, `plain`), `color` (`neutral`, `accent`, `danger`), `size` (`small` 32 px in dense work panels, `regular` 40 px in dialogs, the launcher and Settings, `large`). One `flat` + `accent` button per screen. An icon-only button is `icon` + `label`; a delete is `color="danger"` with a verb and the trash icon.
- Every user-visible string goes through `useT()` (`@/shared/i18n`), not a literal — `bun run check:i18n`
  fails a build with an un-catalogued string. New keys go in the `locales/en.ts` and
  `locales/id.ts` of the deepest unit that uses them (a feature's `src/features/<f>/locales/`, a component folder's own
  `locales/`, `src/app/locales/` for the shell, `src/shared/locales/` for shared words), alphabetically,
  `feature.component-name.key` style. There is no list to edit: `src/app/i18n/catalogues/{en,id}.ts` merge every part by
  glob into one chunk per locale, and a key declared in two parts throws in dev and tests. Only `src/app/i18n` may import a
  `locales/` folder (`rona/locales-import`); a key missing from `id.ts` is a type error.
- Never use `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or `new Function` (SRS-ARC-015; no lint
  rule checks this, review does), not just a style preference: user-controlled strings (file names, EXIF,
  keywords) are rendered as text, never as markup.
- Open a dialog with `useAppStore(s => s.ui.openModal)("export")`; modals are features (`src/features/<id>`, `index.ts` exports `modal`) rendered by `app/modals/ModalHost.tsx`, never imported by a page.
- `shared/components/ui` (and `a11y`, `rating`) are pure, prop-driven primitives. A complex component used by two or more features gets its own folder `shared/components/<name>/` (with `index.ts`), laid out like a feature: its own `helpers/`, `hooks/`, `services/` and `stores/`, and it may use the global store (`@/app/stores`).
- Never use `window.confirm` / `window.prompt` / `window.alert`: ask with `confirmDialog({ title, destructive })` or
  `promptDialog({ title, label })` from `@/shared/components/ui` (an in-app modal, awaited; `ConfirmDialogHost` is
  mounted once in `App.tsx`). Only the browser's own permission prompts stay native.
- An icon-only button is wrapped in `IconTooltip` with the same text as its `aria-label` (not the native `title`). For
  a menu trigger, wrap the `…MenuTrigger` itself so the tooltip and the menu share one trigger.
- Never hardcode an app URL: build it with `paths` from `@/app/router/paths` (`paths.library(id)`, `paths.develop(id, imageId)`).
- Class names via `cn()` (`@/shared/helpers` — `clsx` + `tailwind-merge`), not template-literal
  concatenation.
- A component with non-trivial keyboard/focus behaviour needs a test using
  `@testing-library/react` (see `src/features/develop/tests/unit-test/components/color-wheel.test.tsx`
  for a real example: fake timers for `requestAnimationFrame`-driven state, a small harness
  component to hold controlled state, `screen.getByRole` queries).

---

## 6. Adding a Store Slice

App-wide state lives in **one Zustand store** (`useAppStore`, `src/app/stores/`: `zustand/vanilla`, bound to React with
`bindStore`), composed from typed
slices (`src/app/stores/*.store.ts`). State only one feature reads lives in that feature's `stores/` (never persisted):
Develop's editing session (`features/develop/stores/editor.store.ts`, which writes every edit back into the catalog
record) and its UI state, and Library's UI state. A slice itself knows nothing about
saving (SRS-ARC-007): `src/app/stores/persistence/` hands every project change to the saver in `core/project`, wired
when the first project loads.

```ts
// src/app/stores/my.store.ts
import type { SliceCreator } from "./types/slice.types"
import type { MySlice } from "./types/stores.types"

export const createMySlice: SliceCreator<MySlice> = (set, get) => ({
  myValue: 0,
  setMyValue: value =>
    set(state => {
      state.mySlice.myValue = value // immer middleware: mutate the draft directly
    })
})
```

- Add the slice's shape to the relevant interface in `src/app/stores/types/stores.types.ts` and wire
  `createMySlice` into the root store composition.
- If a field is a **persisted preference**, add its shipped default to `DEFAULT_PREFERENCES` in
  `src/app/stores/constants/preferences.constants.ts` too — "Reset to Defaults" and "Copy diagnostics" (which lists non-default
  preferences by name) both read from there.
- A value loaded from `localStorage`/a project file is **untrusted input**: normalise it (see
  `normalizeTheme`/`normalizeAccent`/`normalizeLocale` in `src/app/stores/preferences.store.ts` for the pattern — an
  unrecognised or retired value resolves to a safe default, deterministically, never throws).

---

## 7. Updating an AI Model

Full procedure: [`src/core/ai/models/README.md`](src/core/ai/models/README.md#updating-a-model). Short version:

1. Replace the `.onnx` file in `src/core/ai/models/` (same filename).
2. `bun run models:manifest` — recomputes size/SHA-256 and bumps the version automatically when the
   hash changed.
3. `bun run check:models` — confirms the manifest matches the file, has a licence and attribution, and
   a CC-BY model's credit is in that README.
4. Commit `src/core/ai/model-manifest.data.json` and deploy. `core/ai/services/ai-session.service.ts` verifies a model's SHA-256 against
   the manifest before creating a session (SRS-FTR-051) — an unlisted or tampered file is treated as
   unavailable, never silently used. The device keeps one checked copy per model in Cache Storage (not in the service
   worker's caches), so an update downloads only what changed.

---

## 8. Testing

- **Unit tests** (`bun test`) live in `<unit>/tests/unit-test/<kind>/` of their feature or layer, mirroring the kind folders
  (`src/features/develop/tests/unit-test/stores/editor-store.test.ts`). Each module of `core` is a unit of its own:
  `src/core/<module>/tests/{unit-test/<kind>,integration-test,e2e-test}/` (`check:layout` rejects a test anywhere else
  under `src/core`). Prove behaviour at the smallest level that can: unit first, integration for units working together,
  e2e only for user journeys. Import the unit
  with a relative path to the file, not through the barrel — that would test the public API surface, not the unit.
  Shared helpers live in `src/test/`: `factories.ts`, `store-test-utils.ts` (`resetStore`), `setup.ts`, `compat/`,
  `fixtures/`, `fuzz/`.
- **Integration tests** (`bun test`, several units wired together, e.g. a page with its stores) live in
  `<unit>/tests/integration-test/`.
- **Commands:** `bun run test:unit` (unit tests and `src/test`), `bun run test:integration`, `bun run test` (both, plus
  `mcp/tests`), and `bun run test:all` (`test` + Playwright `test:e2e` + `test:flows`).
- **Pure functions first.** A function with no React and no I/O is the cheapest thing to test
  well — extract logic into `helpers/` specifically so it's easy to cover (this repo's session history
  is full of "extracted for testability" commits; it's the house style, not a one-off).
- **Component tests** use `@testing-library/react`: render, query by role, fire events, assert on
  the rendered output — not implementation details. Fake timers for anything driven by
  `requestAnimationFrame` (drag/gesture handling).
- **Scripts and guards** (`scripts/*.ts`) are tested with `bun test` too —
  see `scripts/guards.test.ts`, run via `bun run check`'s `test:guards` step.
- **How the tests run on bun.** `bunfig.toml` `[test]` preloads `src/test/vite-syntax.ts` (the three Vite spellings bun 1.4.5
  lacks: `import.meta.glob`, `import.meta.env.DEV/PROD/MODE`, `?url`), `src/test/dom-setup.ts` (a happy-dom browser in every
  file) and `src/test/setup.ts` (English catalogue). Always run with `--parallel` (it implies `--isolate`): module mocks and
  globals are per file only then. A test that must run without a browser starts with `import "@/test/node-env"`
  (what `// @vitest-environment node` was). Helpers in `src/test`: `mockModule(path, replace)` (replaces some exports and
  keeps the rest; call it before the code under test runs), `mocked(fn)`, `resetModules()` (the next `await import()`
  evaluates the app afresh), `stubGlobal` / `stubGetter` / `unstubAllGlobals()`, `waitUntil()`, `advanceTimers(ms)` (async
  clock advance, because bun's `vi.advanceTimersByTime` fires everything due without letting promise chains run) and
  `expectFile()` (a text equals a committed file). Things bun does differently from Vitest: fake timers also fake
  `Bun.sleep` (wait with `setImmediate`); `vi.spyOn` cannot spy accessors; `await` a `.rejects` / `.resolves` matcher on
  the spot; `vi.resetAllMocks()` also wipes the implementation of a `vi.fn(impl)` made at module level. A newer bun
  has some of this built in (`[test] environment`, a fuller `vi`): when `bun --version` has it, the helpers can go.
- **e2e** (Playwright): a feature's own specs live in `src/features/<x>/tests/e2e-test/`; cross-cutting ones stay in `e2e/`
  (`flows`, `golden`, `pwa`, …). `bun run test:flows` is the one you'll run most; it also picks up every `e2e-test/`
  folder under `src/`, `core` included. `pwa`, `perf` and `soak` need a production build first (`bun run build`). The
  projects are listed in `playwright.config.ts` and in `docs/Test-Plan-and-QA.md` §2.4. The dev server for e2e is on
  port 5174, the preview on 4174 (`E2E_DEV_PORT`, `E2E_PORT`).
- Coverage baselines live in `scripts/coverage-baseline.json`; `bun run check:coverage` fails a build whose line
  coverage drops more than 0.3 points below them in any tracked area — it never requires raising a number, only not
  regressing. The engine is at 99.9%, so new `core` code comes with its tests.

---

## 9. Common Patterns

### 9.1 A pure function, tested, exported for reuse

```ts
// core/export/helpers/export-job.helpers.ts
export function canCopyOriginalExif(
  settings: Pick<ExportSettings, "format" | "metadata" | "includeLocation">,
  sourceMimeType: string
): boolean {
  return (
    settings.format === "jpeg" &&
    settings.metadata === "all" &&
    settings.includeLocation &&
    sourceMimeType === "image/jpeg"
  )
}
```

Small, named, independently testable — the pattern to reach for before writing a large
conditional inline inside an I/O-heavy function that's hard to unit-test directly.

### 9.2 Normalising untrusted input onto a safe default

```ts
// app/stores/preferences.store.ts
export function normalizeAccent(value: unknown): AccentColor {
  return ACCENTS.includes(value as AccentColor) ? (value as AccentColor) : "ember"
}
```

Every value coming from `localStorage`, a project file, a sidecar or a preset goes through
something like this before it reaches app state — never trust, always coerce to a known-good shape.

### 9.3 Conditional class names

```tsx
import { cn } from "@/shared/helpers"

const classes = cn("base-classes", isActive && "active-classes", isLarge ? "text-lg" : "text-sm")
```

---

## 10. Gotchas

Real pitfalls hit during this codebase's own development — not hypothetical ones.

- **Export is tiled; never add a whole-frame export path** (ADR-0026). A new render pass needs an entry in
  `core/export/constants/halo.constants.ts` (a test fails otherwise), and anything position-dependent in a shader must
  use the full-frame uv built from `gl_FragCoord` + `uTile`, not the target's own `vUV`, or tiles will show seams.
  `bun run test:golden` compares every case tiled vs whole-frame.
- **LibRaw is vendored WASM too.** `src/core/codecs/decode/vendor/libraw/` is built by `scripts/build-libraw-wasm.sh`
  (Docker, emsdk 5.0.7, libraw-wasm at a pinned commit plus `scripts/libraw-wasm/libraw_wrapper.cpp`, which adds
  `process()`/`imageRows()` so export can read the demosaiced image in strips and `develop()` so one opened file gives
  its half and full size). `rona_libraw.h` holds the fixes per camera, `rona_threads.h` the multi-threaded loops, which
  must stay bit-identical to LibRaw's. After a rebuild run `scripts/libraw-wasm/check.mjs` (its header says which sample
  files it needs). There is no `libraw-wasm` npm dependency any more.
- **So are the JPEG XL, JPEG 2000 and VC-5 decoders** (ADR-0059). `src/core/codecs/decode/vendor/{jxl,jp2,vc5}/` are built by
  `scripts/build-{jxl,jp2,vc5}-wasm.sh` (Docker, pinned image and sources). Import a decoder through its folder's `index.ts`
  and run it only in a worker: their heaps do not shrink, so the codec worker ends after each job. No Adobe SDK code.
- **The JPEG encoder/decoder is vendored WASM.** `src/core/codecs/encode/vendor/jpeg-turbo/` is the output of
  `scripts/build-jpeg-wasm.sh` (Docker, pinned emsdk image, SHA-256-checked libjpeg-turbo source) plus
  `scripts/jpeg-wasm/rona_jpeg.c`. Change the C wrapper, re-run the script and commit both; lint and `bun fmt` skip the
  vendor folder.
- **`core/` may only import `core/`.** Not a style guideline — an oxlint boundary rule and its own typecheck
  (`tsconfig.core.json`, ADR-0058): no React, no DOM, no store, no translations, no Vite syntax. A constant the engine needs (e.g. `MAX_MASKS_PER_IMAGE`,
  `HISTORY_LIMIT`) is defined in `core/` and _re-exported_ from `app/config/app.config.ts` for everyone else —
  never the other way around. Model-load progress reaches the status bar through an injected reporter.
- **`vite.config.ts` and `src/` are different TypeScript projects.** `vite.config.ts` is covered by
  `tsconfig.node.json` (a separate `composite` project); a `src/` test importing something from
  `vite.config.ts` directly fails with `TS6307` in both directions, and can produce confusing,
  unrelated type errors elsewhere by mixing the two projects' lib graphs. If a constant needs to be
  shared between them (e.g. the CSP string), put it in its own file under `src/app/config/` and
  have `vite.config.ts` import _from_ `src/`, then add that one file to `tsconfig.node.json`'s
  `include`.
- **The CSP is delivered via `<meta>`, not a header — and that's deliberate.** A dedicated worker
  script takes its _own_ response headers, not the document's; a site-wide header CSP would apply
  `script-src` to `/workers/*.js` too and break LibRaw's Emscripten glue (`new Function`). The one
  exception is `Content-Security-Policy-Report-Only`, which is header-only by spec (`<meta>` can't
  carry it); it is still sent on the HTML document only (`documentHeaders`), because on worker scripts it made
  every worker report its own internals.
- **`bunx` for a one-shot tool, `overrides` (in `package.json`) for a transitive vulnerability.** Don't add a
  new direct dependency for something used once (SBOM generation uses `bunx @cyclonedx/cdxgen`,
  not an installed package). When `bun audit` flags a transitive dependency, override its version
  range with an explicit upper bound (`>=patched <nextMajor`) — an unbounded override can silently
  jump a major version and break an unrelated peer dependency (this happened once with `vitest`).
- **A CSP-blocked request never reaches Playwright's `request` event.** Chromium blocks a
  `connect-src` violation before it's dispatched as a network request at all — a network-only e2e
  assertion can pass even when something is actually trying to phone home. Pair it with a
  `securitypolicyviolation`/console listener if the test's whole point is catching that regression
  (see `e2e/pwa/zero-egress.spec.ts`).
- **Additive-only schema migrations.** `core/entities/project-db`'s migrations only ever _add_ an
  optional field with a default — never rename or remove one. That's what makes the v1.3.0 ↔ v2
  rollback guarantee possible: dropping the new field recovers the old database exactly (see
  `src/test/compat/upgrade-rehearsal.test.ts`).
- **A new persisted project field must be named in two places besides the database.** `persistedProjectChanged`
  (`core/project/helpers`) decides whether a change is saved, and `PARTS` (`core/project/constants`) decides whether the
  edit journal keeps it until the save. Miss one and the field is lost quietly.
- **A moved file breaks path-keyed guards quietly.** Baselines for coverage areas, colour literals, i18n literals and
  chunk sizes are keyed by path or name. After a move, compare totals before re-recording (`--update`), and never
  swallow a missing input file in a guard: a guard that silently finds nothing passes everything.
- **`import.meta.env` isn't necessarily ready when `vite.config.ts` loads.** Don't reach for
  `@/shared/*` modules that assume a fully-initialised Vite runtime from inside `vite.config.ts` —
  keep anything it imports dependency-free.
- **Headless Chrome has no pointer, so the app shows its mobile layout.** `DESKTOP_QUERY` and the `md:` variant need
  `(pointer: fine)`, and a headless Chrome on Linux (`--ozone-platform=headless`) reports `pointer`/`hover` as none, so a
  Chrome DevTools MCP session sees no search column or sidebar. Launch that Chrome with
  `--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2` (fine
  pointer, hover capable); `emulate` cannot set these, and a CDP `Emulation.setEmulatedMedia` override is dropped when
  its session closes. Playwright's Desktop Chrome profile already sets them. The desktop layout also needs the
  viewport to be at least the `MOBILE_MAX` width.
- **The MCP server (`mcp/`) is plain Node, outside the bundle.** Run it with `node mcp/server.ts` (Node type stripping: no
  enums, no parameter properties; `tsconfig.mcp.json` is in `bun check -b`). It reuses pure helpers from
  `src/core/entities/{catalog,mcp-bridge}`, whose relative imports have no extension: `mcp/resolve-hook.ts` adds it, so
  those two folders must stay free of `@/` aliases, React and DOM. `ws`, `zod` and `@modelcontextprotocol/sdk` are imported
  from `mcp/` only. The tab's side is `src/app/services/mcp-bridge/` (lazy: nothing loads or connects while Settings >
  MCP is off; a change that makes it connect with the switch off breaks the zero-egress test). A new tool: its
  params parser in `core/entities/mcp-bridge`, the handler in `mcp-tools.service.ts` (through an existing store action),
  the registration in `mcp/tools/`, and a row in `design-system/foundations/Mcp.mdx` (edit it in the workspace root, not here).
  The e2e `e2e/flows/mcp.spec.ts` spawns the real server against the dev server (port 5174, or `E2E_DEV_PORT`).
