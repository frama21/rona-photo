# Contributing to LUMEN

Thanks for looking at contributing. This guide covers project structure, adding a feature slice,
adding a UI component, updating an AI model, and the gotchas that aren't obvious from the code
alone (SRS-ARC-016). It's kept in sync with the code in the same change that changes the code
(SRS-ARC-018) — if you find it wrong, that's a bug, fix it alongside whatever you were actually doing.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Project Structure](#2-project-structure)
3. [Development Workflow](#3-development-workflow)
4. [Adding a Feature Slice](#4-adding-a-feature-slice)
5. [Adding a UI Component](#5-adding-a-ui-component)
6. [Adding a Store Slice](#6-adding-a-store-slice)
7. [Updating an AI Model](#7-updating-an-ai-model)
8. [Testing](#8-testing)
9. [Common Patterns](#9-common-patterns)
10. [Gotchas](#10-gotchas)

---

## 1. Getting Started

### 1.1 Prerequisites

- **Node.js ≥ 20** (Node 24 is the pinned version; `corepack enable` picks up the pinned pnpm version)
- **pnpm ≥ 12** (`packageManager` in `package.json` pins the exact version; `corepack enable` gets it for you). pnpm
  settings live in `pnpm-workspace.yaml`, not in `package.json`: `overrides` for security pins, and `allowBuilds`,
  where a dependency's build script is blocked unless it is listed `true` (only `lefthook`, which installs the git
  hook). A new dependency that needs its script fails the install until someone decides and records it there.
- **Chrome/Edge 120+** recommended for development (File System Access API); Firefox/Safari fall back to an OPFS-backed project instead of a real folder

### 1.2 Install and run

```bash
git clone <this repo>
cd lumen-photo
pnpm install
pnpm dev           # http://localhost:5173 — COOP/COEP headers are already configured for WASM
```

`cp .env.example .env.local` if you need to override a `VITE_*` variable (model base URL, max
catalog size, feature flags) — the checked-in defaults work for normal development.

### 1.3 Scripts you'll actually run day to day

| Script                                  | What it does                                                                                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                              | Vite dev server                                                                                                                                |
| `pnpm build`                            | Type-check (`tsc -b`) + production build + PWA assets                                                                                          |
| `pnpm preview`                          | Serve the production build locally (needed for anything behind `pnpm test:pwa`)                                                                |
| `pnpm test`                             | Vitest unit tests                                                                                                                              |
| `pnpm test:watch`                       | Vitest in watch mode                                                                                                                           |
| `pnpm lint` / `lint:fix`                | ESLint 9 flat config, incl. layer and feature-graph boundary rules ([§2](#2-project-structure))                                                |
| `pnpm typecheck`                        | `tsc --noEmit` on the app project                                                                                                              |
| `pnpm format`                           | Prettier                                                                                                                                       |
| `pnpm check`                            | All the guard scripts: forbidden deps, import cycles, feature-graph, tokens, i18n, models, contrast, file size, traceability, guard self-tests |
| `pnpm run ci`                           | `lint && typecheck && test:coverage && check:coverage && check && build && check:dist && check:size` — the whole local quality gate            |
| `pnpm test:golden`                      | Golden-image render tests (Chromium + SwiftShader, deterministic)                                                                              |
| `pnpm test:flows`                       | Playwright user-journey tests on the dev server                                                                                                |
| `pnpm test:pwa`                         | Offline + zero-egress + Trusted Types trial, on the production build                                                                           |
| `pnpm audit` / `pnpm sbom`              | Dependency vulnerability check / generate a CycloneDX SBOM                                                                                     |
| `pnpm models:manifest` / `check:models` | Recompute an AI model's size/hash/version / verify the manifest matches                                                                        |

Run `pnpm run ci` before you consider anything done — it's the whole quality gate, and it only
runs locally (there is no CI service configured for this repo; see `docs/PRD.md` A-15).

---

## 2. Project Structure

LUMEN is **feature-based**, not the older "entities/widgets/pages" style you may have seen
elsewhere in this repo's history — that was the pre-revamp layout and no longer exists.

```
src/
├── app/         # Bootstrap, routing, persistence wiring — the only place that "owns" the store's lifecycle
├── engine/      # React-free: render (WebGL2/WebGPU), codec (decode/encode/EXIF), domain (edit-settings,
│                #   masks, presets, xmp, project-db). Runs in a Web Worker; no DOM, no React (ADR-0002).
│                #   May only import itself — enforced by ESLint boundaries, not just convention.
├── features/    # One directory per feature (welcome, library, develop, export, ai, …). Cross-feature
│                #   imports go through another feature's `index.ts` only, and only along the edges
│                #   listed in `features.graph.json` (a DAG, checked by `pnpm check:features`).
└── shared/      # UI primitives, i18n, config, small utilities. May import engine, not features.
```

Layer import rules (ESLint boundaries, `eslint.config.js`):

| From       | May import                              |
| ---------- | --------------------------------------- |
| `engine`   | `engine` only                           |
| `shared`   | `shared`, `engine`                      |
| `features` | `features`, `store`, `engine`, `shared` |
| `app`      | everything                              |

A feature's own internals follow one shape:

```
features/my-feature/
├── model/     # types, constants (optional — small features skip this)
├── api/       # services, store-adjacent logic, hooks
├── lib/       # pure functions (the easiest place to unit test)
├── ui/        # React components
└── index.ts   # the feature's PUBLIC API — everything another feature imports goes through here
```

Not every feature has all four subdirectories — `diagnostics` (`src/features/diagnostics/`) is a
good small reference: just `lib/` and `ui/`, each with a colocated `__tests__/`.

---

## 3. Development Workflow

### 3.1 Branching and commits

**Trunk-based, short-lived branches** — no `develop`/`release/*` branches. Branch off `main`,
keep the branch alive for as long as the change takes, open a PR back to `main`. Flags (feature
gates, env vars) cover anything that has to land before it's finished.

Commit messages follow **Conventional Commits** (`type(scope): subject`), matching this repo's own
history:

```
feat(export): default omits GPS even in "All" mode, explicit warned opt-in
fix(masks): cap the number of masks a sidecar can declare
docs(security): correct three ASVS rows that claimed a control not yet shipped
test(security): parser fuzz/property coverage for TIFF, XMP, LUT, presets, masks
chore(deps): clean pnpm audit via overrides
```

Types in use: `feat`, `fix`, `docs`, `test`, `chore`, `perf`, `refactor`. Scope is usually the
feature or concern touched. No attribution footers.

### 3.2 Before opening a PR

- `pnpm run ci` green.
- If you touched a structural path (new feature, new cross-feature edge, a locked decision), add
  or update an ADR under `docs/adr/` (see `docs/adr/README.md`). `pnpm check:adr` (SRS-ARC-018)
  diffs your branch against `main` and flags a structural change with no `docs/`/README touch in
  the same diff — run it before opening the PR, not as a CI gate (it's a reviewer aid, not a hard
  block: some structural diffs genuinely don't need a new ADR, and the script can't judge that).
- If you touched a security-relevant control, keep `docs/Security.md` in sync in the same PR.
- New or changed functions carry a JSDoc comment (`eslint-plugin-jsdoc`, reported as warnings):
  a description, `@param` for each parameter and `@returns` when it returns a value. Leave types
  to TypeScript; don't repeat them as `{type}`. React components (PascalCase) and inline callbacks
  are exempt. Existing code is being backfilled, so don't add new warnings in files you touch.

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

## 4. Adding a Feature Slice

1. **Create the directory** and its public API file:

   ```bash
   mkdir -p src/features/my-feature/{lib,ui}
   touch src/features/my-feature/index.ts
   ```

2. **Write the logic in `lib/`** as plain, pure, exported functions first — they're the cheapest
   thing to unit-test and the least likely to need a rewrite later. Only reach for `api/` (a hook,
   a service with side effects) once something genuinely needs React lifecycle or I/O.

3. **Write the UI in `ui/`** — see [§5](#5-adding-a-ui-component).

4. **Export the public API** in `index.ts` — only what other features or `app/` actually need:

   ```ts
   export { MyFeatureDialog } from "./ui/MyFeatureDialog"
   export { computeMyFeatureThing } from "./lib/my-feature"
   export type { MyFeatureState } from "./lib/my-feature"
   ```

   Nothing outside the feature should ever import past `index.ts` (e.g. `@/features/my-feature/lib/my-feature`
   directly) — that's what the feature-graph lint rule catches.

5. **If another feature needs to import this one**, add the edge to `features.graph.json`'s
   `graph` object and add the feature's name to `migrated` if it isn't there yet (only `migrated`
   features get the generated boundary rules — see the file's own `_note`). Run
   `pnpm check:features` to confirm the graph is still a DAG.

6. **Colocate tests** under `lib/__tests__/` and `ui/__tests__/` — see [§8](#8-testing).

---

## 5. Adding a UI Component

- Compose from `@/shared/ui` primitives (Base UI-backed: `Button`, `Dialog`, `Select`, `Switch`, …)
  rather than reaching for a new dependency — check `src/shared/ui/index.ts` before writing a
  primitive from scratch.
- Every user-visible string goes through `useT()` (`@/shared/i18n`), not a literal — `pnpm check:i18n`
  fails a build with an un-catalogued string. New keys go in the owning part's `i18n/en.ts` and
  `i18n/id.ts` (a module's `src/modules/<m>/i18n/`, `src/app/i18n/messages/` for the shell, or
  `src/shared/i18n/locales/` for shared words), alphabetically, `feature.component-name.key` style. A new module's part
  is added to `src/app/i18n/{en,id}.ts`; a key missing from `id.ts` is a type error.
- Never use `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or `new Function` — these are lint
  errors (SRS-ARC-015), not just a style preference: user-controlled strings (file names, EXIF,
  keywords) are rendered as text, never as markup.
- Open a dialog with `useAppStore(s => s.ui.openModal)("export")`; modals are modules (`src/modules/<id>`, `index.ts` exports `modal`) rendered by `app/modals/modal-host.tsx`, never imported by a page.
- `shared/components/ui` (and `a11y`, `rating`) are pure, prop-driven primitives. A complex component used by two or more modules gets its own folder `shared/components/<name>/` (with `index.ts`), laid out like a module: its own `lib/`, `hooks/`, `services/` and store, and it may use the global store (`@/app/stores`).
- Never hardcode an app URL: build it with `paths` from `@/app/router/paths` (`paths.library(id)`, `paths.develop(id, imageId)`).
- Class names via `cn()` (`@/shared/lib/cn` — `clsx` + `tailwind-merge`), not template-literal
  concatenation.
- A component with non-trivial keyboard/focus behaviour needs a test using
  `@testing-library/react` (see `src/features/develop/edit-panel/ui/__tests__/color-wheel.test.tsx`
  for a real example: fake timers for `requestAnimationFrame`-driven state, a small harness
  component to hold controlled state, `screen.getByRole` queries).

---

## 6. Adding a Store Slice

The whole app has **one Zustand store** (`useAppStore`, `src/app/stores/`), composed from typed
slices (`src/app/stores/*.store.ts.ts`) — there is no per-feature store. Persistence, migration and
save-to-disk are handled centrally in `src/app/stores/persistence/`; a slice itself knows nothing about
saving (SRS-ARC-007).

```ts
// src/app/stores/slices/my-slice.ts
import type { StateCreator } from "zustand"
import type { AppStore, MySlice } from "../types"

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], MySlice>

export const createMySlice: Creator = (set, get) => ({
  myValue: 0,
  setMyValue: value =>
    set(state => {
      state.mySlice.myValue = value // immer middleware: mutate the draft directly
    })
})
```

- Add the slice's shape to the relevant interface in `src/app/stores/types.ts` and wire
  `createMySlice` into the root store composition.
- If a field is a **persisted preference**, add its shipped default to `DEFAULT_PREFERENCES` in
  `ui-slice.ts` too — "Reset to Defaults" and "Copy diagnostics" (which lists non-default
  preferences by name) both read from there.
- A value loaded from `localStorage`/a project file is **untrusted input**: normalise it (see
  `normalizeTheme`/`normalizeAccent`/`normalizeLocale` in `ui-slice.ts` for the pattern — an
  unrecognised or retired value resolves to a safe default, deterministically, never throws).

---

## 7. Updating an AI Model

Full procedure: [`public/models/README.md`](public/models/README.md#updating-a-model). Short version:

1. Replace the `.onnx` file in `public/models/` (same filename).
2. `pnpm models:manifest` — recomputes size/SHA-256 and bumps the version automatically when the
   hash changed.
3. `pnpm check:models` — confirms the manifest matches the file, has a licence and attribution, and
   a CC-BY model's credit is in that README.
4. Commit `model-manifest.data.json` and deploy. `ai-session.ts` verifies a model's SHA-256 against
   the manifest before creating a session (SRS-FTR-051) — an unlisted or tampered file is treated as
   unavailable, never silently used.

---

## 8. Testing

- **Unit tests** (Vitest) live in a colocated `__tests__/` next to the code they test:
  `lib/__tests__/foo.test.ts`, `ui/__tests__/Foo.test.tsx`. Import from the sibling file with a
  relative path (`../foo`), not through the feature's `index.ts` — that would test the public API
  surface, not the unit.
- **Pure functions first.** A function with no React and no I/O is the cheapest thing to test
  well — extract logic into `lib/` specifically so it's easy to cover (this repo's session history
  is full of "extracted for testability" commits; it's the house style, not a one-off).
- **Component tests** use `@testing-library/react`: render, query by role, fire events, assert on
  the rendered output — not implementation details. Fake timers for anything driven by
  `requestAnimationFrame` (drag/gesture handling).
- **Scripts and guards** (`scripts/*.mjs`) are tested with Node's built-in test runner, not Vitest —
  see `scripts/guards.test.mjs`, run via `pnpm run check`'s `test:guards` step.
- **e2e** (Playwright, `e2e/`) has several projects (`flows`, `golden`, `pwa`, `visual`, `xbrowser`,
  `deploy`) — `pnpm test:flows` is the one you'll run most; the others need a production build
  first (`pnpm build`) and are documented at the top of `playwright.config.ts`.
- Coverage floors live in `scripts/coverage-baseline.json`; `pnpm check:coverage` fails a build that
  drops below them for any tracked area — it never requires raising a number, only not regressing.

---

## 9. Common Patterns

### 9.1 A pure function, tested, exported for reuse

```ts
// features/export/api/export-service.ts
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
// app/stores/ui.store.ts + preferences.store.ts
export function normalizeAccent(value: unknown): AccentColor {
  return ACCENTS.includes(value as AccentColor) ? (value as AccentColor) : "blue"
}
```

Every value coming from `localStorage`, a project file, a sidecar or a preset goes through
something like this before it reaches app state — never trust, always coerce to a known-good shape.

### 9.3 Conditional class names

```tsx
import { cn } from "@/shared/lib/cn"

const classes = cn("base-classes", isActive && "active-classes", isLarge ? "text-lg" : "text-sm")
```

---

## 10. Gotchas

Real pitfalls hit during this codebase's own development — not hypothetical ones.

- **`engine/` may only import itself.** Not a style guideline — an ESLint boundary rule
  (ADR-0002). A shared constant the engine needs (e.g. `RAW_EXTENSIONS`, `MAX_LUT_CUBE_SIZE`) is
  defined in the engine and _re-exported_ from `app/config/app.config.ts` for everyone else —
  never the other way around.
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
- **`pnpm dlx` for a one-shot tool, `overrides` (in `pnpm-workspace.yaml`) for a transitive vulnerability.** Don't add a
  new direct dependency for something used once (SBOM generation uses `pnpm dlx @cyclonedx/cdxgen`,
  not an installed package). When `pnpm audit` flags a transitive dependency, override its version
  range with an explicit upper bound (`>=patched <nextMajor`) — an unbounded override can silently
  jump a major version and break an unrelated peer dependency (this happened once with `vitest`).
- **A CSP-blocked request never reaches Playwright's `request` event.** Chromium blocks a
  `connect-src` violation before it's dispatched as a network request at all — a network-only e2e
  assertion can pass even when something is actually trying to phone home. Pair it with a
  `securitypolicyviolation`/console listener if the test's whole point is catching that regression
  (see `e2e/pwa/zero-egress.spec.ts`).
- **Additive-only schema migrations.** `shared/entities/project-db`'s migrations only ever _add_ an
  optional field with a default — never rename or remove one. That's what makes the v1.3.0 ↔ v2
  rollback guarantee possible: dropping the new field recovers the old database exactly (see
  `src/test/compat/upgrade-rehearsal.test.ts`).
- **`import.meta.env` isn't necessarily ready when `vite.config.ts` loads.** Don't reach for
  `@/shared/*` modules that assume a fully-initialised Vite runtime from inside `vite.config.ts` —
  keep anything it imports dependency-free.
