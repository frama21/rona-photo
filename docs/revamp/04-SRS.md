# 04 — Software Requirements Specification (SRS)

**Product:** LUMEN v2 (revamp of v1.3.0)
**Document status:** Draft 0.3 · 2026-09-19 · Owner: _TBD_
**Related:** [README](README.md) (decisions D-01…D-16) · [01 PRD](01-PRD.md) (`REQ-*`) · [02 User Journey & Flow](02-User-Journey-and-Flow.md) (`UJ-*`, `FL-*`)

> The SRS turns PRD requirements into **testable "shall" statements**. It never redefines a PRD ID; every row cites the `REQ-*` it satisfies. Numeric thresholds marked **TBC** are fixed at the end of Phase 0 (P0) after measurement.

---

## 1. Introduction

### 1.1 Purpose and scope

This document specifies what LUMEN v2 **shall** do and the qualities it **shall** have, for the revamp of a live, client-only photo editor. It covers:

1. a **regression contract** that keeps every v1.3.0 behaviour valid (§3),
2. **changed** behaviour (structure, UI kit, design, accessibility, i18n, data, PWA update),
3. **new** features (§11),
4. non-functional, interface and verification requirements.

Out of scope: server components (none exist), the Python training project (A-10), and implementation design (see the SDD).

### 1.2 Conventions

| Item       | Convention                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ID         | `SRS-<AREA>-nnn` (areas below)                                                                                                                                                       |
| Keywords   | **shall** = mandatory · **should** = recommended · **may** = optional (RFC 2119 sense)                                                                                               |
| **Rel**    | Release train from PRD §9.2: **R1** Restructure · **R2** New identity, UI kit, i18n infrastructure · **R3** Accessibility, performance, Indonesian · **R4** Hardening, XMP read-back |
| **Verify** | **T** automated test · **A** analysis/measurement · **I** inspection (code/config/document) · **D** manual demonstration or audit                                                    |
| **Status** | **BL** baseline, must be preserved · **CH** exists, must change · **NEW** new                                                                                                        |
| Test cases | `TC-nnn` are assigned in the Test Plan (doc 06) and cite `SRS-*` IDs                                                                                                                 |

Areas: `CON` constraints · `BL` baseline contract · `ARC` architecture · `UIK` UI kit · `DSN` design · `CTL` interaction controls · `A11` accessibility · `I18` internationalisation · `DAT` data · `ENG` render engine · `LIB` library/catalog · `PWA` offline & update · `FTR` features · `NFR` non-functional · `IF` interfaces.

### 1.3 References

PRD 0.2 · User Journey 0.2 · `PRODUCT_KNOWLEDGE.md` v1.3.0 · `GRAPH_REPORT.md` (commit `89f949a2`) · WCAG 2.2 · OWASP ASVS 5.0 · OWASP Top 10 (2025) · RFC 2119.

## 2. Overall description

### 2.1 Product perspective

LUMEN is a static, installable web app. All processing happens in the browser tab; the host only serves static files and response headers.

```mermaid
flowchart LR
  subgraph Browser["Browser tab (cross-origin isolated)"]
    UI["Main thread: React UI and Zustand store"]
    ENG["Engine: renderers, codecs, colour math (no React)"]
    W1["Worker: LibRaw WASM"]
    W2["Worker: ONNX Runtime"]
    W3["Worker: export"]
  end
  subgraph Storage["Browser storage"]
    FS["File System Access: project folder"]
    OPFS["OPFS"]
    IDB["IndexedDB"]
    CS["Cache Storage and service-worker caches"]
    LS["localStorage: UI preferences only"]
  end
  Host["Static host: HTML, JS, WASM, models, headers"]
  UI --> ENG
  UI --> W1
  UI --> W2
  UI --> W3
  W3 --> ENG
  UI --> FS
  UI --> OPFS
  UI --> IDB
  UI --> LS
  Host -->|"first load and updates only"| CS
  CS --> UI
```

### 2.2 User classes

Personas P1–P6 (PRD §5). Requirements that exist mainly for one class name it in the Traces column.

### 2.3 Operating environment

| Environment              | Requirement                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Browsers                 | Chrome/Edge 120+ (full), Firefox 121+ and Safari 17+ (OPFS import-copy mode), Chrome Android 120+, iOS/iPadOS 17+     |
| Graphics degradation     | WebGPU → WebGL2 → Canvas 2D preview of core adjustments                                                               |
| Memory                   | < 2 GB desktop, < 1 GB mobile                                                                                         |
| Low-end reference (A-13) | Android ≈ 4 GB (Snapdragon 6-series class) and an 8 GB laptop without a discrete GPU; lab emulation: CPU throttled 4× |

### 2.4 Design and implementation constraints

**SRS-CON** — constraints inherited from decisions and from v1.3.0 behaviour that is _deliberately unusual_. Each **shall** be preserved and has a guard test or inspection.

| ID          | Constraint                                                                                                                                                                                                                                                         | Origin                 | Rel | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | --- | ------ | ------ |
| SRS-CON-001 | The stack **shall** be React 19.3, TypeScript (strict), Tailwind CSS 4, Zustand, and shadcn 4.21.0 on Base UI. Radix and TanStack packages **shall not** appear in the dependency tree.                                                                            | D-01…D-07              | R1  | T, I   | CH     |
| SRS-CON-002 | The CSP **shall** be delivered as a document-scoped `<meta>` tag and **shall not** be sent as a site-wide header, because worker scripts inheriting it break LibRaw's dynamic-code glue and every RAW then fails silently. `'unsafe-eval'` **shall not** be added. | v1.3.0 §12.2, gotcha 1 | All | T, I   | BL     |
| SRS-CON-003 | The app **shall** be cross-origin isolated (`COOP: same-origin`, `COEP: require-corp`, `CORP: cross-origin`); a post-deploy check **shall** assert `self.crossOriginIsolated === true` and a RAW decode succeeds.                                                  | v1.3.0 §12.3           | All | T, D   | BL     |
| SRS-CON-004 | Bundled ONNX models **shall** be cached CacheFirst and versioned through `MODEL_VERSIONS`; replacing a model **shall** require bumping its version so the cache key changes.                                                                                       | gotcha 2               | All | T, I   | BL     |
| SRS-CON-005 | The auto-enhance parameter contract (`PARAM_ORDER`, `PARAM_SPEC`) **shall** be identical between the app and the training project; a contract test **shall** fail on divergence.                                                                                   | gotcha 3               | R4  | T      | CH     |
| SRS-CON-006 | Exposure **shall** remain in raw EV end to end and be applied with `exp2()` in linear light before the sRGB-space tone curve.                                                                                                                                      | gotcha 4               | All | T      | BL     |
| SRS-CON-007 | Auto **shall** remain one-directional (highlights ≤ 0, shadows ≥ 0), its chromatic-aberration estimate **shall** stay conservative, and Auto Enhance **shall** sync the whole settings object bypassing Auto-Sync narrowing.                                       | gotchas 5, 6           | All | T      | BL     |
| SRS-CON-008 | In Library `0` **shall** be the Purple label and in Develop `0` **shall** fit to screen; star keys **shall** toggle so a rating can be cleared.                                                                                                                    | gotcha 7               | All | T      | BL     |
| SRS-CON-009 | Inside store actions the shared `deepClone` **shall** be used; `structuredClone` **shall not** be applied to immer drafts.                                                                                                                                         | gotcha 8               | R1  | T, I   | BL     |
| SRS-CON-010 | `applyPartialSettings` and `hydrateMasks` **shall** keep their finite-number and key-whitelist guards (trust boundaries).                                                                                                                                          | gotcha 9               | All | T      | BL     |
| SRS-CON-011 | Texture uploads **shall** use a dedicated scratch unit (`SCRATCH_UNIT = 7`); the geometry pass **shall** flip Y itself (`UNPACK_FLIP_Y_WEBGL` is ignored for `ImageBitmap`).                                                                                       | gotchas 10, 11         | R1  | T      | BL     |
| SRS-CON-012 | Dormant mask fields `refineExpand` / `refineSmooth` **shall** remain readable by both renderers until removed in a single change touching both.                                                                                                                    | gotcha 12              | R1  | I      | BL     |
| SRS-CON-013 | `createRenderer` **shall** remain asynchronous and be awaited by preview, thumbnail and export call sites.                                                                                                                                                         | gotcha 13              | R1  | T, I   | BL     |
| SRS-CON-014 | An unreachable project folder **shall** open read-only and **shall not** diverge into OPFS.                                                                                                                                                                        | gotcha 14              | All | T      | BL     |
| SRS-CON-015 | The in-folder database filename **shall** keep its leading dot (`.lumen-db.json`) so the scanner never imports it as a photo.                                                                                                                                      | gotcha 16              | All | T      | BL     |
| SRS-CON-016 | The pre-paint theme script and `normalizeTheme()` **shall** resolve to the same theme, and any new identity **shall** keep them in sync.                                                                                                                           | gotcha 17              | R2  | T      | BL     |
| SRS-CON-017 | ONNX Runtime assets **shall** resolve same-origin through the configured aliases (`vite.config.ts`, `vitest.config.ts`).                                                                                                                                           | gotcha 19              | R1  | T, I   | BL     |
| SRS-CON-018 | A missing `auto-enhance-cnn.onnx` **shall** degrade to the heuristic without an unhandled error, and the UI **shall** say the model is unavailable (was silent in v1.3.0).                                                                                         | gotcha 20              | R4  | T      | CH     |

### 2.5 Assumptions and dependencies

Assumptions A-01…A-16 and open questions Q-01…Q-14 are maintained in PRD §13. Dependencies: hosting able to send the required headers; real or anonymised v1.x projects for migration fixtures; a licence decision for any lens database (Q-03).

## 3. Baseline preservation contract (`BL`)

All behaviours in PRODUCT_KNOWLEDGE v1.3.0 §3–§12 remain **valid requirements** unless amended by a later section of this SRS. This is the "do not break production" contract.

| ID         | Baseline behaviour that shall be preserved                                                                                                                                                                  | v1.3.0 ref               | Verify | Status |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------ | ------ |
| SRS-BL-001 | Projects (directory and OPFS modes), import (recursive scan, drag-and-drop, RAW embedded preview then demosaic fallback, thumbnails 320/640/1280 + preview, pHash duplicates).                              | §3.2, FR-CAT-001/002     | T, D   | BL     |
| SRS-BL-002 | Grid and filmstrip: three thumbnail sizes, sort modes incl. manual order, multi-select semantics, thumbnails that track edits via content-addressed regeneration.                                           | §3.2, FR-CAT-004         | T      | BL     |
| SRS-BL-003 | Collections, smart collections (rule engine and seeded defaults), compare/survey and overlay modes, delete-from-disk with explicit confirmation.                                                            | §3.2, FR-CAT-003/005     | T      | BL     |
| SRS-BL-004 | Metadata: ratings, colour labels, flags, EXIF display, editable title/caption/copyright/location, hierarchical keywords, keyword sets, full-text search.                                                    | §3.3, FR-META-001…005    | T      | BL     |
| SRS-BL-005 | Develop panels and ranges: Light, Color, Color Grading (wheels, HSL, LUT), Effects, Detail, Optics, Geometry (incl. Upright Auto/Level and Guided), Crop, Retouch, Masking (max 8 masks, combine modes).    | §3.4, §8                 | T      | BL     |
| SRS-BL-006 | History: labeled entries per slider **release**, cap 200, undo/redo, snapshots, hover previews, reset (image, panel, mask).                                                                                 | §3.6, FR-HIS-001…004     | T      | BL     |
| SRS-BL-007 | Presets and sync: built-in/user/partial presets, `.lrtemplate`/`.xmp` best-effort import, hover previews, selective sync, Auto-Sync, Match Total Exposures, XMP/JSON sidecar **write**.                     | §3.5, FR-PRE-001…003     | T      | BL     |
| SRS-BL-008 | AI: Select Subject/Background, Auto + separate "AI Refine" history entry, denoise and super-resolution (RAW-only, batch, cancellable, best-effort DNG), horizon detection.                                  | §3.7, §10, FR-AI-001…006 | T      | BL     |
| SRS-BL-009 | Export: JPEG/PNG/TIFF, 8/16-bit, resize modes, output sharpening, watermark, colour spaces with ICC (TIFF stays sRGB), EXIF for every format, worker queue with progress/ETA/cancel, presets, quick export. | §3.8, §11                | T      | BL     |
| SRS-BL-010 | System: installable offline PWA, File System Access with persisted handles, rebindable shortcuts, touch gestures, Light/Dark themes (no System), density modes, accent colours.                             | §3.9, FR-SYS-001…005     | T, D   | BL     |
| SRS-BL-011 | Security controls of v1.3.0 §12 (CSP, isolation headers, decoder/parser bounds, XMP re-emit validation, mask hydration, LRU URL cache, model output clamping).                                              | §12                      | T, I   | BL     |
| SRS-BL-012 | Known limitations of v1.3.0 §20 remain limitations unless a feature in §11 removes one.                                                                                                                     | §20                      | I      | BL     |
| SRS-BL-013 | **Test-before-move rule:** before any baseline behaviour is refactored, at least one automated test (unit, e2e or golden image) covering it **shall** exist and pass on v1.3.0.                             | PRD §9.1                 | I      | NEW    |

_Traces:_ REQ-DAT-001, REQ-DAT-004, REQ-TST-001, REQ-TST-002, REQ-PRF-001.

## 4. Architecture and code structure (`ARC`)

| ID          | Requirement                                                                                                                                                                                                                                                                        | Traces                   | Rel | Verify | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --- | ------ | ------ |
| SRS-ARC-001 | Source **shall** be organised as `src/app`, `src/features/<name>`, `src/shared`, `src/engine`. Any other top-level source directory requires an ADR.                                                                                                                               | REQ-ARC-001              | R1  | I      | CH     |
| SRS-ARC-002 | Each feature directory **shall** expose an `index.ts` public API; other modules **shall** import a feature only through `@features/<name>`.                                                                                                                                        | REQ-ARC-001, REQ-ARC-002 | R1  | T      | CH     |
| SRS-ARC-003 | Lint **shall** fail on (a) deep imports into a feature, (b) `shared` importing `features` or `app`, (c) `features` importing `app`, (d) one feature importing another's internals. A lint fixture with a deliberate violation **shall** prove each rule.                           | REQ-ARC-002              | R1  | T      | CH     |
| SRS-ARC-004 | `src/engine` **shall not** import `react`, `react-dom`, or `shared/ui`, and **shall** be executable inside a Web Worker.                                                                                                                                                           | REQ-ARC-004              | R1  | T, I   | CH     |
| SRS-ARC-005 | CI **shall** fail when the import graph contains a cycle.                                                                                                                                                                                                                          | REQ-ARC-003              | R1  | T      | BL     |
| SRS-ARC-006 | The `Renderer` interface and `createRenderer(canvas, preference)` **shall** be the only entry to rendering; WebGL2, WebGPU and CPU backends **shall** implement it and pass the same golden suite (§9).                                                                            | REQ-ARC-004              | R1  | T      | CH     |
| SRS-ARC-007 | State slices (catalog, editor, ui, status), the persistence layer (db-sync) and the database schema/hydration **shall** live in separate modules; no slice **shall** import persistence, which **shall** subscribe to the store.                                                   | REQ-ARC-005              | R1  | T, I   | CH     |
| SRS-ARC-008 | Each utility identified as duplicated (`clamp01`, `makeCanvas`, renderer lifecycle helpers, big-endian `u16` writers, colour-label constants) **shall** have exactly one exported implementation; a duplicate-code scan **shall** report ≤ 3% duplication (TBC).                   | REQ-ARC-006              | R1  | A, T   | CH     |
| SRS-ARC-009 | No source file **should** exceed 400 lines and no React component 250 lines, unless an inline waiver cites an ADR; the viewer, adjustment panel, preset/export/sidecar module and AI image operations **shall** be split accordingly.                                              | REQ-ARC-007              | R1  | I, T   | CH     |
| SRS-ARC-010 | Demo/seed data code **shall** be excluded from production builds; a build test **shall** assert its symbols are absent from `dist/`.                                                                                                                                               | REQ-ARC-008              | R1  | T      | CH     |
| SRS-ARC-011 | Navigation **shall** use a typed route table (Welcome, Library, Develop, Compare) with `history` integration and lazy-loaded screens, and **shall not** depend on a router library. Back/Forward **shall** close an open overlay first, then move between screens.                 | REQ-ARC-009              | R1  | T      | CH     |
| SRS-ARC-012 | Grid and filmstrip virtualisation **shall** use an in-repo core (§8); no `@tanstack/*` package **shall** be present.                                                                                                                                                               | REQ-ARC-010, REQ-UIK-001 | R1  | T      | CH     |
| SRS-ARC-013 | CI **shall** fail if `package.json` or the lockfile contains `radix-ui`, `@radix-ui/*`, or `@tanstack/*` (forbidden-dependency guard).                                                                                                                                             | REQ-SEC-005, REQ-UIK-001 | R1  | T      | NEW    |
| SRS-ARC-014 | TypeScript **shall** run in strict mode; `any` **shall** require an inline waiver. Enabling `noUncheckedIndexedAccess` **should** be evaluated in P0 (TBC).                                                                                                                        | REQ-DEV-002              | R1  | I      | CH     |
| SRS-ARC-015 | `dangerouslySetInnerHTML`, `innerHTML`, `eval` and `new Function` **shall not** appear in `src/`; a lint rule **shall** enforce it.                                                                                                                                                | REQ-SEC-001              | All | T      | BL     |
| SRS-ARC-016 | `pnpm install && pnpm dev` **shall** work on a clean machine with Node ≥ 20 and pnpm ≥ 9, with cross-origin isolation headers active in dev; a contributor guide **shall** cover structure, adding a feature slice, adding a UI component, updating a model, and the gotchas list. | REQ-DEV-001              | R4  | D, I   | CH     |
| SRS-ARC-017 | Conventional Commits, the lefthook pre-commit (ESLint, Prettier check, typecheck) and `pnpm ci` **shall** remain; `pnpm ci` **should** complete in ≤ 10 minutes (TBC) so it stays usable by one developer.                                                                         | REQ-DEV-003              | R1  | A      | BL     |
| SRS-ARC-018 | Every decision that changes structure, dependencies or a locked decision **shall** have an ADR; documents in `docs/` **shall** name an owner and be updated in the same change as the code.                                                                                        | REQ-DEV-002              | All | I      | NEW    |

## 5. UI kit and design system (`UIK`, `DSN`)

| ID          | Requirement                                                                                                                                                                                                                                                                                                                                                  | Traces                                 | Rel | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | --- | ------ | ------ |
| SRS-UIK-001 | `components.json` **shall** select a Base UI style (`base-*`); shadcn components **shall** live in `src/shared/ui` and be owned by the repo. The pinned CLI version **shall** be recorded in an ADR (P0).                                                                                                                                                    | REQ-UIK-001                            | R2  | I      | CH     |
| SRS-UIK-002 | A component ownership matrix **shall** map every former Radix primitive and every UI wrapper to Base UI, native HTML, or custom code, with rationale (initial mapping: Appendix A).                                                                                                                                                                          | REQ-UIK-002                            | R2  | I      | NEW    |
| SRS-UIK-003 | Base UI parts **shall** be composed with the `render` prop or wrapper components; `asChild` **shall not** appear in `src/`.                                                                                                                                                                                                                                  | REQ-UIK-001                            | R2  | T      | CH     |
| SRS-UIK-004 | Custom domain controls (adjustment slider, colour wheel, histogram-drag zones, curve, crop and gizmo handles, mask list) **shall** meet the control contracts in §6.                                                                                                                                                                                         | REQ-UIK-003                            | R2  | T      | CH     |
| SRS-UIK-005 | Every `shared/ui` component and every domain control **shall** have a Storybook story showing default, hover, focus, active, disabled, error and loading states in both themes and both locales, with an automated a11y check. Story coverage **may** be narrowed per PRD cut line 1.                                                                        | REQ-UIK-004                            | R2  | T      | NEW    |
| SRS-UIK-006 | Colour, spacing, radius, typography, shadow and motion values **shall** be design tokens (CSS variables mapped via `@theme inline`); components **shall not** contain hard-coded colour literals. A lint or test **shall** detect literals.                                                                                                                  | REQ-DSN-001                            | R2  | T      | CH     |
| SRS-DSN-001 | The application **shall** present the new visual identity specified in the UI/UX document (doc 03), replacing "Darkroom Instrument".                                                                                                                                                                                                                         | REQ-DSN-001                            | R2  | I, D   | CH     |
| SRS-DSN-002 | Light and Dark themes **shall** both meet §7 contrast rules; System theme **shall not** be reintroduced; a legacy stored `'system'` value **shall** resolve to the OS preference once.                                                                                                                                                                       | REQ-DSN-002, REQ-DSN-005               | R2  | T      | BL     |
| SRS-DSN-003 | Layout behaviour **shall** match v1.3.0 breakpoints (mobile < 768, tablet < 1280, desktop ≥ 1280) and the per-breakpoint arrangement of sidebar, panel, filmstrip, toolbar and status bar. Screenshot baselines **shall** exist for 3 widths × 2 themes × 2 locales.                                                                                         | REQ-DSN-003, REQ-TST-004               | R2  | T      | BL     |
| SRS-DSN-004 | Motion **shall** be defined by tokens; all CSS and JS animation **shall** be neutralised under `prefers-reduced-motion`, verified for CSS, framer-motion and any View Transition use.                                                                                                                                                                        | REQ-DSN-004, REQ-A11Y-009              | R2  | T      | CH     |
| SRS-DSN-005 | Stored v1.x preferences (theme, density, accent id, GPU backend, preview resolution, shortcut overrides, panel state) **shall** load without user action; accent ids (blue, violet, emerald, rose) **shall** load as-is and drive `--accent`; a missing or unknown accent id **shall** map to `blue` (UI/UX §3.2).                                           | REQ-DSN-005                            | R2  | T      | CH     |
| SRS-DSN-006 | Brand assets (mark, favicon, PWA icons 192/512 and maskable, manifest colours) **shall** be generated by script from the new identity and validated.                                                                                                                                                                                                         | REQ-DSN-006                            | R2  | T, I   | NEW    |
| SRS-DSN-007 | The UI **shall** use **one self-hosted variable font family (Inter Variable)**, weight axis only, with `font-variant-numeric: tabular-nums` for numeric readouts; Space Grotesk and JetBrains Mono packages **shall** be removed. `font-display: swap` with a metric-matched fallback **shall** avoid layout shift; no text **shall** be smaller than 12 px. | REQ-DSN-001, REQ-PRF-005               | R2  | T, I   | CH     |
| SRS-DSN-008 | The Edit panel **shall** follow the information architecture in UI/UX §5.2 (Light open by default; Color Mix and Grading under Color; tool rail for Crop, Heal, Masking, Presets; left tabs for Snapshots, History, Info); every v1.3.0 tool **shall** remain reachable in ≤ 2 interactions, verified by an e2e reachability test.                           | REQ-DSN-007                            | R2  | T      | CH     |
| SRS-DSN-009 | The interface **shall** implement the identity "Calm Light": neutral (R=G=B) chrome greys, one accent, the two-tone focus token pair, and the brand assets in `docs/assets/brand`; the top bar **shall** keep help and settings in a fixed position on every screen.                                                                                         | REQ-DSN-001, REQ-DSN-006, REQ-A11Y-005 | R2  | I, D   | NEW    |

## 6. Interaction controls (`CTL`)

### 6.1 Adjustment slider contract

| ID          | Requirement                                                                                                                                                                                                                                 | Traces                     | Rel | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --- | ------ | ------ |
| SRS-CTL-001 | The slider **shall** emit **live** value events while the user drags, types or presses keys, and exactly **one commit** event on pointer release, key release, blur or Enter.                                                               | REQ-UIK-003, REQ-PRF-003   | R2  | T      | CH     |
| SRS-CTL-002 | The committed value **shall** equal the last live value (property test over random interaction sequences, including keyboard steps and quick release). This guards the v1.3.0 stale-value defect.                                           | REQ-UIK-003                | R2  | T      | CH     |
| SRS-CTL-003 | Values **shall** clamp to the parameter range from the single metadata source (`LIGHT_PARAMS`, `COLOR_PARAMS`, …); non-finite input **shall** be rejected.                                                                                  | REQ-UIK-003, REQ-SEC-006   | R2  | T      | BL     |
| SRS-CTL-004 | Keyboard: ←/↓ decrease and →/↑ increase by one step, Shift multiplies the step by 10, PageUp/PageDown move by 10 steps, Home/End jump to min/max. A numeric input **shall** mirror the value and accept Enter (commit) and Escape (revert). | REQ-A11Y-002, REQ-A11Y-007 | R2  | T      | CH     |
| SRS-CTL-005 | Each slider **shall** provide a visible reset control that restores the default and creates one history entry.                                                                                                                              | REQ-A11Y-002               | R2  | T      | NEW    |
| SRS-CTL-006 | Pressing Escape during a drag **shall** cancel it and restore the pre-drag value with no history entry.                                                                                                                                     | REQ-UIK-003                | R2  | T      | NEW    |
| SRS-CTL-007 | ARIA: the control **shall** expose role `slider` (or a native range input) with an accessible name, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and a localised `aria-valuetext` including units (e.g. "+0.5 EV").                   | REQ-A11Y-001, REQ-A11Y-006 | R2  | T      | CH     |
| SRS-CTL-008 | The pointer target of every slider **shall** be ≥ 24×24 CSS px on desktop and ≥ 44 px height on touch layouts; pointer capture **shall** keep the drag active outside the control.                                                          | REQ-A11Y-003               | R2  | T      | CH     |
| SRS-CTL-009 | While a slider is scrubbed, the mask overlay **shall** hide, and the render **shall** be rAF-coalesced (at most one render per frame regardless of update count).                                                                           | REQ-PRF-003                | R2  | T      | BL     |

### 6.2 Other domain controls

| ID          | Requirement                                                                                                                                                                                                                                                                  | Traces                     | Rel | Verify | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --- | ------ | ------ |
| SRS-CTL-010 | Histogram: RGB + Luma display with clipping indicators, sampling throttled to ≈ 120 ms from the clean (overlay-free) target; drag zones **shall** be focusable with arrow-key adjustment; a text summary (clipping shadows/highlights, dominant range) **shall** be exposed. | REQ-A11Y-002, REQ-A11Y-006 | R3  | T      | CH     |
| SRS-CTL-011 | Crop: handles **shall** be focusable and nudge with arrow keys (Shift = larger step); numeric fields **shall** edit position, size, aspect and angle; changes **shall** be announced.                                                                                        | REQ-A11Y-002               | R3  | T      | CH     |
| SRS-CTL-012 | Linear and radial gradient masks **shall** offer numeric fields for position, angle and feather, and focusable handles with arrow nudge.                                                                                                                                     | REQ-A11Y-002               | R3  | T      | CH     |
| SRS-CTL-013 | Clone/heal spots **shall** offer numeric source/destination offsets and arrow nudge for the focused spot.                                                                                                                                                                    | REQ-A11Y-002               | R3  | T      | CH     |
| SRS-CTL-014 | Reordering of collections, smart collections and photos in a collection **shall** be possible without dragging ("Move up", "Move down", "Move to top/bottom") and **shall** announce the new position.                                                                       | REQ-A11Y-002               | R3  | T      | CH     |
| SRS-CTL-015 | Zoom, next/previous photo, sidebar toggle, quick rating and import **shall** have visible button or menu alternatives to pinch, swipe, edge-swipe, long-press and drag-and-drop respectively.                                                                                | REQ-A11Y-002               | R3  | T      | CH     |
| SRS-CTL-016 | An announcer service **shall** provide one polite live region for value changes (debounced ≈ 250 ms for repeated updates) and one assertive region for errors; announcements **shall** be localised.                                                                         | REQ-A11Y-006, REQ-I18-001  | R3  | T      | NEW    |
| SRS-CTL-017 | Shortcuts: the registry **shall** support rebinding, conflict detection and persisted overrides; single-character shortcuts **shall** be **disable-able** in Settings and **shall not** fire while a text field is focused or an overlay captures keys.                      | REQ-A11Y-007               | R3  | T      | CH     |
| SRS-CTL-018 | Focus: dialogs **shall** trap focus and return it to the trigger on close; grid and filmstrip **shall** use roving focus; focused elements **shall not** be fully obscured by sticky UI (navbar, filmstrip, sheets, toasts).                                                 | REQ-A11Y-004, REQ-A11Y-007 | R3  | T      | CH     |

## 7. Accessibility — WCAG 2.2 AA (`A11`)

SRS-A11-001: All screens and overlays listed in User Journey §5.1 **shall** conform to WCAG 2.2 Level AA (traces REQ-A11Y-001; verify T, D; rel R3).

Criteria with specific LUMEN implications (all other A/AA criteria apply generally and are audited with the checklist in doc 06):

| ID          | WCAG SC                           | LUMEN requirement                                                                                                                                                                                                              | Traces                     | Verify | Rel |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- | ------ | --- |
| SRS-A11-002 | 1.1.1 Non-text content            | The canvas has an accessible name and a description of the active photo and edit state; thumbnails have text alternatives (file name, rating, flag, label).                                                                    | REQ-A11Y-006               | T, D   | R3  |
| SRS-A11-003 | 1.3.1 Info and relationships      | Grid uses grid semantics with row/column counts and indexes; panels use headings and grouped controls; form errors are programmatically tied to fields.                                                                        | REQ-A11Y-001               | T      | R3  |
| SRS-A11-004 | 1.4.3 / 1.4.11 Contrast           | Text ≥ 4.5:1 (large text ≥ 3:1); component boundaries, focus rings, slider tracks and thumbs ≥ 3:1, in both themes; state is never conveyed by colour alone.                                                                   | REQ-A11Y-008               | T, A   | R2  |
| SRS-A11-005 | 1.4.4 / 1.4.10 / 1.4.12           | Non-canvas UI works at 200% zoom, reflows at 320 CSS px where content is not two-dimensional, and tolerates text-spacing overrides.                                                                                            | REQ-A11Y-011               | T, D   | R3  |
| SRS-A11-006 | 2.1.1 / 2.1.2 Keyboard, no trap   | Every function is keyboard-operable; no keyboard trap outside modal dialogs that release on Escape.                                                                                                                            | REQ-A11Y-007               | T      | R3  |
| SRS-A11-007 | 2.1.4 Character key shortcuts     | Single-key shortcuts can be turned off or remapped (SRS-CTL-017).                                                                                                                                                              | REQ-A11Y-007               | T      | R3  |
| SRS-A11-008 | 2.4.3 / 2.4.7 Focus order/visible | Logical focus order per screen (User Journey §7); a visible focus indicator on every focusable element in both themes.                                                                                                         | REQ-A11Y-007               | T      | R3  |
| SRS-A11-009 | **2.4.11 Focus not obscured**     | Sticky elements never fully cover the focused control; scroll-padding and offset rules are applied; tested with filmstrip, bottom sheet and toast visible.                                                                     | REQ-A11Y-004               | T      | R3  |
| SRS-A11-010 | **2.5.7 Dragging movements**      | Every drag interaction has a single-pointer or keyboard alternative per User Journey §6 (SRS-CTL-004…015).                                                                                                                     | REQ-A11Y-002               | T      | R3  |
| SRS-A11-011 | **2.5.8 Target size (minimum)**   | Pointer targets ≥ 24×24 CSS px, or meet a documented spacing/equivalent exception; mobile layouts keep 44 px minimum for primary controls.                                                                                     | REQ-A11Y-003               | T      | R2  |
| SRS-A11-012 | **3.2.6 Consistent help**         | The "Copy diagnostics / Help" entry appears in the same relative place on every screen.                                                                                                                                        | REQ-A11Y-005               | I      | R3  |
| SRS-A11-013 | **3.3.7 Redundant entry**         | Export settings, metadata and sync choices are remembered within a flow and pre-filled; users are not asked to re-enter information already provided.                                                                          | REQ-A11Y-005               | T      | R3  |
| SRS-A11-014 | 3.1.1 / 3.1.2 Language            | `<html lang>` reflects the locale; content in another language is marked (SRS-I18-004).                                                                                                                                        | REQ-I18-003                | T      | R2  |
| SRS-A11-015 | 4.1.2 / 4.1.3 Name/status         | Custom controls expose name, role, value; status messages (import progress, export completion, errors, saved state) are announced without moving focus.                                                                        | REQ-A11Y-006               | T      | R3  |
| SRS-A11-016 | 2.3.3 (guidance) Reduced motion   | `prefers-reduced-motion` is honoured by CSS and JS animation (SRS-DSN-004).                                                                                                                                                    | REQ-A11Y-009               | T      | R2  |
| SRS-A11-017 | Assistive-technology matrix       | Each release **shall** be checked with NVDA (Firefox and Chrome), VoiceOver (Safari macOS and iOS) and TalkBack (Chrome Android); the reduced matrix (NVDA + VoiceOver) applies if PRD cut line 3 is used.                     | REQ-A11Y-010               | D      | R3  |
| SRS-A11-018 | 2.4.7 Focus visible (design)      | The focus indicator **shall** be the two-tone ring from tokens `--focus-inner` / `--focus-outer` (`0 0 0 2px inner, 0 0 0 4px outer`), visible on any surface or photo, never removed, and applied to every focusable element. | REQ-A11Y-007, REQ-A11Y-008 | T, I   | R2  |

_Not applicable:_ 3.3.8 Accessible Authentication (no authentication). 4.1.1 Parsing is obsolete in WCAG 2.2.

## 8. Library and virtualisation (`LIB`)

| ID          | Requirement                                                                                                                                                                                                                                                                    | Traces                     | Rel | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- | --- | ------ | ------ |
| SRS-LIB-001 | The virtualisation core **shall** be pure TypeScript: given scroll offset, viewport size, item size, column count, gap and overscan it **shall** return the visible range, item positions and total size; it **shall** support responsive column counts and cell-size changes. | REQ-ARC-010                | R1  | T      | NEW    |
| SRS-LIB-002 | With 10,008 photos the grid **shall** render ≤ 60 item nodes (P0 baseline: 36) and scroll with p95 frame time ≤ 20 ms on the low-end profile (P0 baseline 19 ms; goal ≤ 16.7 ms).                                                                                              | REQ-ARC-010, REQ-PRF-006   | R1  | A, T   | CH     |
| SRS-LIB-003 | Scroll position **shall** be preserved when switching Library ↔ Develop ↔ Library and when the sort order or filter is unchanged.                                                                                                                                              | REQ-PRF-006                | R1  | T      | NEW    |
| SRS-LIB-004 | The grid **shall** expose grid semantics (`aria-rowcount`, `aria-colcount`, row/column indexes) although only visible rows are in the DOM, and arrow keys **shall** move focus by cell, PageUp/PageDown by viewport, Home/End to first/last, scrolling as needed.              | REQ-A11Y-006, REQ-A11Y-007 | R3  | T      | NEW    |
| SRS-LIB-005 | Selection semantics **shall** be unchanged: click, Ctrl/Cmd, Shift-range, Ctrl/Cmd+A; Enter opens the focused photo.                                                                                                                                                           | REQ-A11Y-007               | R1  | T      | BL     |
| SRS-LIB-006 | The filmstrip **shall** use the same core, keep the active photo in view, and expose its items as a labelled list with the current item marked.                                                                                                                                | REQ-ARC-010                | R1  | T      | CH     |
| SRS-LIB-007 | Object URLs **shall** be revoked after use and the URL cache **shall** stay LRU-bounded (`MAX_URL_CACHE`).                                                                                                                                                                     | REQ-PRF-004                | R1  | T      | BL     |

## 9. Render engine (`ENG`)

| ID          | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Traces                   | Rel | Verify | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --- | ------ | ------ |
| SRS-ENG-001 | The pass order **shall** be GEOMETRY → ADJUST → MASK×N → BLUR → FINISH; changing it **shall** require an ADR and updated golden images.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | REQ-ARC-004, REQ-TST-001 | R1  | T, I   | BL     |
| SRS-ENG-002 | A **golden-image suite** **shall** be generated from v1.3.0 before engine refactoring (P0), covering: neutral, exposure, white balance, tone zones, HSL, colour grading, LUT, vignette, seeded grain, sharpen/NR, geometry (crop, rotate, flip, keystone), brush/linear/radial/AI/compound masks, retouch, B&W, both backends.                                                                                                                                                                                                                                                                                                                                                                 | REQ-TST-001              | R1  | T      | NEW    |
| SRS-ENG-003 | Golden comparison **shall** be enforced **per backend** (WebGL2 against its own references, WebGPU against its own): per-channel maximum absolute difference ≤ 2/255 and mean absolute difference ≤ 0.05/255 versus the v1.3.0 reference (measured in P0: repeated renders on the deterministic software renderer are bit-identical; values in `e2e/golden/tolerance.json`). WebGPU-versus-WebGL2 parity **shall** be measured and reported on every run with a per-case allow-list of known differences (P0 audit F-8…F-10) that only shrinks; it is not a pass/fail bound until those differences are resolved. CI **shall** use a deterministic software renderer for reference comparison. | REQ-TST-001              | R1  | T      | NEW    |
| SRS-ENG-004 | `Renderer.render(editSettings, masks, options)` **shall** behave identically for live preview, thumbnail regeneration and export; the grain seed **shall** derive from the image (`grainSeedFor`) so all three share one pattern.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | REQ-ARC-004              | R1  | T      | BL     |
| SRS-ENG-005 | `createRenderer` **shall** choose WebGPU when an adapter exists and fall back to WebGL2 on any failure (Auto), honour an explicit user choice, and fall back to Canvas 2D when neither API exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | REQ-ARC-004              | R1  | T      | BL     |
| SRS-ENG-006 | Intermediate targets **shall** be `RGBA16F` when `EXT_color_buffer_float` is available (else `RGBA8`), pooled as three full-resolution and two half-resolution targets; programs and uniform locations **shall** be cached.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | REQ-PRF-004              | R1  | T, I   | BL     |
| SRS-ENG-007 | Thumbnail signatures (`${id}.${sig}.jpg`) **shall** include an engine-version component; a change to any shader or pass **shall** change the signature (test that mutating the engine version invalidates thumbnails).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | REQ-DAT-001              | R1  | T      | BL     |
| SRS-ENG-008 | A burst of N ≥ 100 store updates within one frame **shall** produce exactly one render call.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | REQ-PRF-003              | R1  | T      | BL     |
| SRS-ENG-009 | Histogram sampling **shall** run from the clean target at ≤ 8 Hz and **shall not** block the frame budget on the low-end profile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | REQ-PRF-003              | R1  | A      | BL     |
| SRS-ENG-010 | Long tasks (RAW demosaic, AI inference, export) **shall** run off the main thread with progress and cancellation; the main thread **shall** stay responsive (no task > 50 ms attributable to them).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | REQ-PRF-002, REQ-PRF-006 | R1  | A      | BL     |

## 10. Data, migration and compatibility (`DAT`)

| ID          | Requirement                                                                                                                                                                                                                                                                                                          | Traces                   | Rel | Verify | Status |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --- | ------ | ------ |
| SRS-DAT-001 | A **compatibility corpus** captured in P0 **shall** contain: single-file DB, sharded DB (> 1,000 images, 500 per chunk), OPFS DB, `.lumen.json` and `.xmp` sidecars, user presets, export presets, and a v1.x localStorage snapshot. v2 **shall** open every item and produce the expected state snapshot.           | REQ-DAT-001              | R1  | T      | NEW    |
| SRS-DAT-002 | The database **shall** carry an integer `schemaVersion`; a database without it is version 1. Migrations **shall** be forward-only, pure, idempotent and registered in order, each with tests.                                                                                                                        | REQ-DAT-002              | R1  | T      | NEW    |
| SRS-DAT-003 | Before the first migration write, a backup (`.lumen-db.v1.bak`, or the equivalent in OPFS) **shall** be created and retained until the project has been opened successfully in v2 at least N = 3 times (TBC).                                                                                                        | REQ-DAT-002              | R1  | T      | NEW    |
| SRS-DAT-004 | A database whose `schemaVersion` exceeds what the app supports **shall** open read-only with a notice and **shall not** be written.                                                                                                                                                                                  | REQ-DAT-002, REQ-DAT-003 | R1  | T      | NEW    |
| SRS-DAT-005 | Schema evolution within v2 **shall** be **additive**: new fields are optional with defaults; existing fields are neither renamed nor removed. A frozen copy of the v1.3.0 hydrate logic **shall** be kept in tests and **shall** load a v2-written database without loss of v1 data. This is the rollback guarantee. | REQ-DAT-003              | R2  | T      | NEW    |
| SRS-DAT-006 | Atomic write (swap-file commit with `.bak`), automatic recovery from `.bak`, sharding thresholds (1,000 / 500) and adaptive debounce (≈ 1 s) **shall** remain; truncated and corrupted files **shall** be covered by tests.                                                                                          | REQ-DAT-001              | R1  | T      | BL     |
| SRS-DAT-007 | Existing identifiers (localStorage keys, IndexedDB names, DB and sidecar filenames, shard marker, cache names `lumen-models`, `lumen-ai-assets`, `lumen-wasm`) **shall** not change; new keys **shall** use the `lumen` stem.                                                                                        | REQ-DAT-001, REQ-DAT-005 | All | T, I   | BL     |
| SRS-DAT-008 | Sidecar output (`.lumen.json`, Lightroom-compatible `.xmp` with `crs:*` mapping) **shall** stay byte-compatible for unchanged settings, and unmodelled Lightroom values **shall** be echoed only if they validate as a balanced, whitelisted `rdf:` container, otherwise escaped.                                    | REQ-DAT-004              | All | T      | BL     |
| SRS-DAT-009 | Persisted UI preferences **shall** be migrated by a registry keyed by preference version, covering the new identity (SRS-DSN-005) and the locale (SRS-I18-003).                                                                                                                                                      | REQ-DAT-001, REQ-DSN-005 | R2  | T      | CH     |
| SRS-DAT-010 | Upgrade rehearsal: a scripted test **shall** open each corpus item in v1.3.0, then v2, then v1.3.0 (via the frozen hydrate) and assert user-visible data equality.                                                                                                                                                   | REQ-DAT-003              | R4  | T      | NEW    |

## 11. Internationalisation (`I18`)

| ID          | Requirement                                                                                                                                                                                                                                                           | Traces                   | Rel | Verify | Status |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --- | ------ | ------ |
| SRS-I18-001 | All user-facing strings (labels, tooltips, ARIA text, errors, notifications, empty states, dialog copy) **shall** come from typed message catalogues; a lint rule **shall** flag string literals in JSX text and accessibility attributes.                            | REQ-I18-001              | R2  | T      | NEW    |
| SRS-I18-002 | Locales **shall** be `en` (default fallback) and `id`; each **shall** be a separately loaded chunk, precached by the service worker, and available offline. Locale chunks **shall** be within the bundle budget (TBC).                                                | REQ-I18-001, REQ-I18-002 | R2  | T, A   | NEW    |
| SRS-I18-003 | Initial locale **shall** derive from `navigator.languages` (Indonesian if the first supported language is `id`, else English); the user **shall** be able to switch in Settings ▸ General; the change **shall** apply without reload and persist.                     | REQ-I18-002              | R2  | T      | NEW    |
| SRS-I18-004 | `<html lang>` **shall** equal the active locale; text in another language (for example file names or user keywords) **shall** not be forced to the UI language, and language-specific fragments **should** carry a `lang` attribute.                                  | REQ-I18-003              | R2  | T      | NEW    |
| SRS-I18-005 | A build check **shall** fail when any key exists in one locale and not the other, and when a key is unused; **100% coverage** in both locales **shall** be a release gate (R3).                                                                                       | REQ-I18-004              | R2  | T      | NEW    |
| SRS-I18-006 | A pseudo-locale (+40% length, accented characters) **shall** be available in development; visual tests **shall** show no clipped or overlapping essential text at the three breakpoints. Truncated text **shall** expose its full value (tooltip or accessible name). | REQ-I18-004              | R2  | T      | NEW    |
| SRS-I18-007 | Counts, dates, times and file sizes **shall** be formatted with `Intl` APIs for the active locale.                                                                                                                                                                    | REQ-I18-005              | R2  | T      | NEW    |
| SRS-I18-008 | Photographic readouts (`ƒ/2.8`, `1/250s`, `ISO 100`, `85mm`, EV values) **shall** be locale-invariant and rendered in the monospace readout style.                                                                                                                    | REQ-I18-005              | R2  | T      | BL     |
| SRS-I18-009 | Numeric inputs **shall** accept `.` and `,` as decimal separators in every locale and display values using the active locale's separator.                                                                                                                             | REQ-I18-005              | R2  | T      | NEW    |
| SRS-I18-010 | Location entry **shall** accept decimal degrees with `.` and an optional N/S/E/W suffix as a `lat, lon` pair, independent of locale; the field help **shall** state this.                                                                                             | REQ-I18-006              | R2  | T      | CH     |
| SRS-I18-011 | A per-locale glossary of photo-editing terms **shall** be maintained so terminology stays consistent (e.g. exposure, highlights, shadows, clarity, dehaze, vignette).                                                                                                 | REQ-I18-004              | R3  | I      | NEW    |
| SRS-I18-012 | Indonesian copy **shall** follow the style guide in UI/UX §8 (casual register, "kamu", no slang); the product owner **shall** approve the glossary and the strings before R3 (A-16).                                                                                  | REQ-I18-004              | R3  | I      | NEW    |

## 12. PWA, offline and update (`PWA`)

| ID          | Requirement                                                                                                                                                                                                                       | Traces                   | Rel | Verify | Status |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --- | ------ | ------ |
| SRS-PWA-001 | The service worker **shall** precache the shell, self-hosted fonts and locale chunks, and cache `/(models\|ort)/*.{onnx,wasm,mjs}` and any `*.wasm` CacheFirst (`lumen-ai-assets`, `lumen-wasm`).                                 | REQ-PWA-001              | R2  | T, I   | BL     |
| SRS-PWA-002 | A newly installed service worker **shall** wait; the UI **shall** show an "update ready" notice; the update **shall** be applied on the next project open or on explicit user action, **never** during an active editing session. | REQ-PWA-001              | R2  | T      | CH     |
| SRS-PWA-003 | An e2e test in offline mode **shall** complete import → edit → export with zero failed network requests (after first load).                                                                                                       | REQ-PWA-001, REQ-SEC-007 | R2  | T      | BL     |
| SRS-PWA-004 | Old caches **shall** be removed only when the new version is active and no open client uses them.                                                                                                                                 | REQ-PWA-001              | R2  | T      | NEW    |

## 13. New and changed features (`FTR`)

### 13.1 XMP read-back at import — REQ-FTR-001 (Must, R4)

| ID          | Requirement                                                                                                                                                                                                                                                   | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| SRS-FTR-001 | On import in a folder-bound project, if `<name>.xmp` exists beside the original, the importer **shall** parse it with the existing regex-based (non-DOM) reader and map supported `crs:*` keys to `EditSettings`.                                             | T      | NEW    |
| SRS-FTR-002 | Values **shall** be coerced, finite-checked and clamped through the same trust boundary as presets (`applyPartialSettings`); unknown keys **shall** be ignored and preserved for re-emit under the existing validation rules.                                 | T      | NEW    |
| SRS-FTR-003 | If a `.lumen.json` sidecar also exists, it **shall** take precedence; the XMP **shall** be used only when no LUMEN sidecar exists.                                                                                                                            | T      | NEW    |
| SRS-FTR-004 | Imported settings **shall** create one history entry labelled "Imported from XMP" and **shall** be optional through an import checkbox (default on).                                                                                                          | T      | NEW    |
| SRS-FTR-005 | Round-trip test: LUMEN → XMP → LUMEN **shall** return the same values within one slider unit for integer sliders and within the documented tolerance for temperature/tint (TBC); a sample set of Lightroom-authored XMP files **shall** import without error. | T      | NEW    |

### 13.2 Range masks — REQ-FTR-002 (Should, after R4)

| ID          | Requirement                                                                                                                                                                                                                               | Verify | Status |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| SRS-FTR-010 | Two new mask kinds, colour-range and luminance-range, **shall** be evaluated in the GPU mask pass on source values, with tolerance and feather; they **shall** combine with New/Add/Subtract/Intersect and count toward the 8-mask limit. | T      | NEW    |
| SRS-FTR-011 | The colour target **shall** be chosen by picking on the canvas **or** by entering a value; luminance bounds **shall** be numeric with sliders; all inputs **shall** meet §6 and §7.                                                       | T      | NEW    |
| SRS-FTR-012 | Hydration **shall** validate the new kinds (unknown kinds dropped, values finite-clamped); golden images **shall** cover both kinds on both backends.                                                                                     | T      | NEW    |

### 13.3 Lens-profile correction — REQ-FTR-003 (Should, conditional on Q-03)

| ID          | Requirement                                                                                                                                                                                                                                       | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| SRS-FTR-020 | Given EXIF make/model/lens, the app **shall** look up a compact, lazily loaded, offline-cached profile (distortion, CA, vignetting) and apply it through the existing `lensProfile` fields; the user **shall** be able to override or disable it. | T      | NEW    |
| SRS-FTR-021 | When no profile matches, the app **shall** say so and leave manual optics unchanged. The database licence **shall** be reviewed and recorded before any data is bundled.                                                                          | I      | NEW    |

### 13.4 Large-image tiled rendering — REQ-FTR-004 (Should, after R4)

| ID          | Requirement                                                                                                                                                                                                                            | Verify | Status |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| SRS-FTR-030 | Images exceeding the GPU texture limit or the texture-memory budget **shall** be processed in tiles with overlap sufficient for blur-based effects; a 100 MP export **shall** complete without out-of-memory on the desktop reference. | A, T   | NEW    |
| SRS-FTR-031 | A 24 MP test image forced through the tiled path **shall** match the untiled render within the golden tolerance (SRS-ENG-003).                                                                                                         | T      | NEW    |

### 13.5 Diagnostics — REQ-FTR-008 (Should, R4)

| ID          | Requirement                                                                                                                                                                                                                                                                                            | Verify | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ |
| SRS-FTR-040 | A "Copy diagnostics" action **shall** produce a text bundle (app version and commit, browser and platform, active GPU backend, cross-origin-isolation status, storage estimate, locale, enabled flags, last sanitised error messages). It **shall not** include file names, paths, photos or metadata. | T      | NEW    |
| SRS-FTR-041 | The bundle **shall** be shown for review before copying, **shall** be copied only on user action, and **shall never** be transmitted by the app.                                                                                                                                                       | T      | NEW    |

### 13.6 Model delivery — REQ-FTR-009 (Should, R4)

| ID          | Requirement                                                                                                                                                                                                                        | Verify | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| SRS-FTR-050 | A `models/manifest.json` **shall** list, per model: name, version, size, SHA-256 and licence/attribution; `MODEL_VERSIONS` **shall** derive from it.                                                                               | T, I   | CH     |
| SRS-FTR-051 | Before creating an ONNX session, the loader **shall** verify the SHA-256 of the fetched model; on mismatch it **shall** treat the model as unavailable (fail closed), report it, and continue with the heuristic where one exists. | T      | NEW    |
| SRS-FTR-052 | A model-update runbook **shall** describe: replace file, update manifest, bump version, deploy, verify cache refresh; the CC-BY-4.0 attribution for the denoise model **shall** remain visible in About.                           | I      | CH     |

### 13.7 Deferred features

REQ-FTR-005 (Upright Full), REQ-FTR-006 (model-based Auto WB) and REQ-FTR-007 (soft-proofing) are **Could**; they are not specified here and enter this SRS only after a decision (Q-01). Content-aware fill, Sky mask and push notifications are **Won't** (PRD §8.3).

## 14. Non-functional requirements (`NFR`)

### 14.1 Performance

Measured on Chromium with the low-end profile (A-13) unless stated. P0 baselines were measured on 2026-09-19 and the thresholds below were **accepted by the owner**: a **gate** fails CI, a **goal** is an improvement target for its release train.

| ID          | Requirement                                                                                                                                                             | Threshold                                                                                                                                                        | Traces      | Verify | Rel |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------ | --- |
| SRS-NFR-001 | No regression against every v1.3.0 baseline listed in PRD §3.3.                                                                                                         | LCP ≤ 807 ms (desktop), CLS ≤ 0.02, entry chunk ≤ +10%                                                                                                           | REQ-PRF-001 | A, T   | All |
| SRS-NFR-002 | Low-end budgets are enforced in CI: LCP, INP, CLS, main-thread blocking time, JS heap, transfer size.                                                                   | **Gate:** LCP ≤ 2.9 s, CLS ≤ 0.02. **Goal (R3):** LCP ≤ 2.5 s. INP p75 ≤ 200 ms: goal only, no gate until a real-device lab exists (F-17)                        | REQ-PRF-002 | T      | R1  |
| SRS-NFR-003 | Slider drag: scripting time per frame stays within budget while the canvas renders.                                                                                     | Goal p95 ≤ 8 ms; **no gate** until measured on a real GPU (F-17)                                                                                                 | REQ-PRF-003 | A      | R2  |
| SRS-NFR-004 | Memory stays bounded; a 10-minute soak (open, edit, navigate 200 photos) shows no unbounded heap growth.                                                                | < 2 GB desktop, < 1 GB mobile; slope ≈ 0                                                                                                                         | REQ-PRF-004 | A      | R3  |
| SRS-NFR-005 | Bundle budgets per entry, route, locale and lazy vendor chunk are enforced (size-limit).                                                                                | Fixed in P0: `scripts/size-budget.json` (per chunk, +10 %); initial JS on Welcome gate ≤ 252 KB gzip                                                             | REQ-PRF-005 | T      | R1  |
| SRS-NFR-006 | Improvement over the P0 baseline on the low-end profile: grid scroll frame time, slider-drag scripting time, open-project-to-interactive time.                          | Fixed: open 10k gate ≤ 650 ms desktop / ≤ 1,500 ms low-end (goal ≤ 500 ms); grid p95 ≤ 20 ms; slider: see NFR-003                                                | REQ-PRF-006 | A      | R3  |
| SRS-NFR-007 | Catalog operations: open 10k catalog, incremental save; RAW full demosaic 26 MP.                                                                                        | Open: gate ≤ 650 ms (goal ≤ 500 ms). Save write: gate ≤ 160 ms (goal ≤ 100 ms); the 3 s debounce above 5,000 images is separate. RAW: no regression from ≈ 3.7 s | REQ-PRF-001 | A      | R1  |
| SRS-NFR-008 | The UI **should** apply React Compiler memoisation where it passes the app's test suite, and keep hot paths (render, histogram, overlays) outside React reconciliation. | Evaluated in P1                                                                                                                                                  | REQ-PRF-003 | A      | R1  |

**P0 baselines (2026-09-19).** Measured values, method and findings: [audit-p0.md §9](audit-p0.md), `perf/baseline.json`. Low-end LCP is already 2.63 s (goal 2.5 s); opening a 10k catalog takes 0.59 s on desktop (goal 0.5 s); slider-drag figures are not valid until measured on a real GPU.

### 14.2 Security and privacy

| ID          | Requirement                                                                                                                                                                                                                                                                                                                         | Traces                   | Verify | Rel |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------ | --- |
| SRS-NFR-010 | The production CSP string **shall** equal the approved value (`default-src 'self'`; `script-src 'self' 'wasm-unsafe-eval'`; `connect-src 'self'`; `object-src 'none'`; …); a test **shall** compare the built `<meta>` to a snapshot, and the header set in `firebase.json` **shall** mirror `securityHeaders` in the build config. | REQ-SEC-001              | T, I   | All |
| SRS-NFR-011 | An e2e test **shall** record all network requests during import → edit → export → AI operation and fail on any request that is not a same-origin static asset (zero egress).                                                                                                                                                        | REQ-SEC-007              | T      | R2  |
| SRS-NFR-012 | Trusted Types **shall** be trialled with `require-trusted-types-for 'script'` in **report-only** mode; LibRaw and ONNX Runtime compatibility **shall** be documented; enforcement **may** follow if clean.                                                                                                                          | REQ-SEC-003              | T, D   | R4  |
| SRS-NFR-013 | Parser property/fuzz tests **shall** cover TIFF (IFD cycles, dimension bombs), XMP, `.cube`/`.3dl`, preset JSON, sidecars and masks, and assert bounded time and memory.                                                                                                                                                            | REQ-SEC-006              | T      | R3  |
| SRS-NFR-014 | `pnpm audit` **shall** be clean in CI, the lockfile committed, and a CycloneDX SBOM produced per release.                                                                                                                                                                                                                           | REQ-SEC-005              | T      | R4  |
| SRS-NFR-015 | A control-to-ASVS map **shall** exist per PRD REQ-SEC-002 (L1 applicable; L2 for file/input, configuration, dependency and privacy), including a not-applicable list.                                                                                                                                                               | REQ-SEC-002              | I      | R4  |
| SRS-NFR-016 | Third-party model files **shall** carry licence and attribution in the manifest and About screen.                                                                                                                                                                                                                                   | REQ-SEC-004, REQ-FTR-009 | I      | R4  |
| SRS-NFR-017 | The default export metadata setting **shall** omit location (GPS) data; when a photo contains location and the user chooses to include it, the dialog **shall** show an explicit warning; "Copyright only" **shall** strip camera, exposure and GPS.                                                                                | REQ-SEC-008              | T      | R4  |
| SRS-NFR-018 | Every parser of untrusted input **shall** enforce size, depth and count caps (doc 08 §7) **before** parsing; patterns applied to untrusted text **shall** be linear-time; pathological inputs and oversized drag-and-drop trees **shall** finish within time and memory bounds.                                                     | REQ-SEC-006              | T      | R3  |
| SRS-NFR-019 | CI **shall** install with a frozen lockfile and blocked lifecycle scripts, pin third-party actions by commit SHA, use least-privilege permissions, scan for secrets, deploy only from the protected branch, and run post-deploy verification (headers, isolation, RAW smoke, model hashes).                                         | REQ-SEC-005              | I, T   | R4  |

### 14.3 Reliability, usability, maintainability, portability

| ID          | Requirement                                                                                                                                                                                   | Traces                   | Verify | Rel |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------ | --- |
| SRS-NFR-020 | No data loss: an interrupted write, a permission loss or a crash **shall** leave the project recoverable from the last committed state (`.bak`).                                              | REQ-DAT-002              | T      | R1  |
| SRS-NFR-021 | The scripted first-edit flow (UJ-01: create project → import → open → change Exposure → export) **shall** complete in ≤ 60 s of scripted time on the desktop reference.                       | REQ-TST-002              | T      | R3  |
| SRS-NFR-022 | Coverage floors: engine and shared-lib ≥ 90%, stores ≥ 80%, hooks ≥ 70%, UI components ≥ 60%; coverage **shall not** decrease.                                                                | REQ-TST-002              | T      | R1  |
| SRS-NFR-023 | E2E **shall** cover UJ-01, 02, 04, 05, 07, 08, 10 on Chromium; a reduced smoke set **shall** run on Firefox and WebKit.                                                                       | REQ-TST-002, REQ-TST-003 | T      | R3  |
| SRS-NFR-024 | axe-core **shall** run on every screen and dialog state in e2e with zero critical or serious violations.                                                                                      | REQ-TST-003              | T      | R2  |
| SRS-NFR-025 | Visual-regression screenshots **shall** exist per breakpoint × theme × locale for the primary screens.                                                                                        | REQ-TST-004              | T      | R2  |
| SRS-NFR-026 | Lighthouse CI **and** a trace-based interaction test **shall** run on the low-end profile in CI.                                                                                              | REQ-TST-005              | T      | R2  |
| SRS-NFR-027 | Cross-browser: Chromium full feature set; Firefox and Safari **shall** open OPFS projects, edit and export (with the in-process export fallback where OffscreenCanvas-WebGL2 is unavailable). | REQ-PRF-001              | T      | R3  |

## 15. External interfaces (`IF`)

### 15.1 Platform APIs

| Interface                      | Use                                                       | Fallback                                      |
| ------------------------------ | --------------------------------------------------------- | --------------------------------------------- |
| File System Access             | Folder-bound projects, sidecars, delete-from-disk, export | OPFS import-copy mode; Downloads              |
| OPFS / IndexedDB               | Project DB, assets, thumbnails                            | IndexedDB (idb-keyval) when OPFS is missing   |
| Cache Storage / Service Worker | Offline shell, WASM, models                               | Network on first load                         |
| WebGPU / WebGL2 / Canvas 2D    | Rendering                                                 | Degradation order per §2.3                    |
| Web Workers, WebAssembly       | RAW decode, ONNX inference, export                        | In-process encoder where workers lack support |
| `CompressionStream`            | 16-bit PNG                                                | 8-bit output                                  |
| `Intl`                         | Locale formatting                                         | English                                       |
| Notifications                  | Local completion notices                                  | In-app toast                                  |
| Trusted Types (report-only)    | DOM-injection defence                                     | Not enforced                                  |

### 15.2 File formats

Input: JPEG, PNG, WebP, GIF, BMP, AVIF, TIFF, HEIC/HEIF (browser dependent), RAW (CR2, CR3, NEF, NRW, ARW, RAF, ORF, RW2, DNG, PEF, RWL, 3FR, FFF, IIQ), `.xmp`, `.lrtemplate`, `.cube`, `.3dl`, preset JSON. Output: JPEG, PNG, TIFF (8/16-bit), best-effort enhancement `.dng`, `.lumen.json`, `.xmp`.

### 15.3 HTTP response headers (production)

`COOP: same-origin` · `COEP: require-corp` · `CORP: cross-origin` · `X-Frame-Options: DENY` · `X-Content-Type-Options: nosniff` · `Referrer-Policy: no-referrer` · `Permissions-Policy` (camera, microphone, geolocation, usb, serial, bluetooth, hid, payment, browsing-topics denied) · `Strict-Transport-Security` · CSP **only** as a document-scoped `<meta>` (SRS-CON-002).

## 16. Verification and traceability

### 16.1 PRD → SRS coverage

| PRD requirement group | SRS coverage                                                       |
| --------------------- | ------------------------------------------------------------------ |
| REQ-ARC-001…010       | SRS-ARC-001…013, SRS-LIB-001…007                                   |
| REQ-UIK-001…004       | SRS-UIK-001…005, SRS-CTL-001…009, SRS-CON-001                      |
| REQ-DSN-001…007       | SRS-UIK-006, SRS-DSN-001…009, SRS-DAT-009                          |
| REQ-A11Y-001…011      | SRS-A11-001…017, SRS-CTL-004…018, SRS-LIB-004                      |
| REQ-PRF-001…006       | SRS-NFR-001…008, SRS-ENG-006…010, SRS-LIB-002/003                  |
| REQ-SEC-001…008       | SRS-CON-002/003, SRS-ARC-013/015, SRS-NFR-010…019, SRS-FTR-050…052 |
| REQ-DAT-001…005       | SRS-DAT-001…010, SRS-BL-001…013, SRS-CON-004/014/015               |
| REQ-TST-001…005       | SRS-ENG-002/003, SRS-NFR-021…027, SRS-BL-013                       |
| REQ-DEV-001…003       | SRS-ARC-014…018                                                    |
| REQ-I18-001…006       | SRS-I18-001…011, SRS-A11-014                                       |
| REQ-PWA-001           | SRS-PWA-001…004                                                    |
| REQ-FTR-001…009       | SRS-FTR-001…052 (FTR-005/006/007 deferred)                         |

### 16.2 Verification approach

Each `SRS-*` row with Verify **T** becomes at least one `TC-*` in doc 06; **A** rows map to a measurement procedure; **I** rows to an inspection checklist item; **D** rows to a scripted manual audit. A requirement is **done** only when its verification passes in CI (or is signed off for **D**).

### 16.3 Traceability check (maintained in doc 06)

`REQ-*` → `SRS-*` → `TC-*` → CI job. A missing link in either direction is a defect in the documents.

## Appendix A — Initial component ownership mapping (proposal for SRS-UIK-002)

Availability and behaviour of each Base UI part **shall** be verified in P0; the final matrix lives in doc 03/05.

| Former Radix primitive (v1.3.0) | Proposed source in v2                                                     | Notes                                                                          |
| ------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| accordion                       | Base UI Accordion                                                         | Develop left-panel sections                                                    |
| checkbox                        | Base UI Checkbox                                                          | `checked` must be strictly boolean; use the explicit indeterminate prop        |
| context-menu                    | Base UI Context Menu                                                      | Touch long-press behaviour needs a visible alternative (SRS-CTL-015)           |
| dialog                          | Base UI Dialog (native `<dialog>` evaluated)                              | Focus trap and restore per SRS-CTL-018                                         |
| dropdown-menu                   | Base UI Menu                                                              | Typeahead and submenus                                                         |
| label                           | Native `<label>`                                                          | No primitive needed                                                            |
| popover                         | Base UI Popover                                                           | Preset preview popovers keep fixed-ratio boxes                                 |
| scroll-area                     | Native overflow with styled scrollbars (Base UI Scroll Area if needed)    | Native scrolling is cheaper on low-end devices                                 |
| select                          | Base UI Select                                                            | Large lists (keywords) may need virtualisation                                 |
| separator                       | Native `<hr>` / `role="separator"`                                        | —                                                                              |
| slider                          | **Custom** adjustment slider (may wrap Base UI Slider for simple sliders) | Contract in §6.1                                                               |
| switch                          | Base UI Switch                                                            | —                                                                              |
| tabs                            | Base UI Tabs                                                              | —                                                                              |
| toggle / toggle-group           | Base UI Toggle / Toggle Group                                             | Tool selection and combine modes                                               |
| tooltip                         | Base UI Tooltip                                                           | Tooltips are supplementary; essential info is never tooltip-only (WCAG 1.4.13) |

## Appendix B — Revision history

| Version | Date       | Change                                                                                                                                                       |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1     | 2026-09-19 | First draft aligned to PRD 0.2 and User Journey 0.2                                                                                                          |
| 0.2     | 2026-09-19 | Added SRS-DSN-007 (single font), SRS-DSN-008/009 (IA, identity), SRS-A11-018 (focus token), SRS-I18-012 (Indonesian style); aligned to PRD 0.3 and UI/UX 0.1 |
| 0.3     | 2026-09-19 | Added SRS-NFR-017 (export privacy), SRS-NFR-018 (input limits, ReDoS), SRS-NFR-019 (CI hardening); aligned to PRD 0.4 and docs 05–08                         |
