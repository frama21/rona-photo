# Product Requirements Document (PRD)

**Product:** RONA — client-side, browser-based RAW photo catalog and non-destructive editor (PWA)
**Release under specification:** RONA v2 (revamp of v1.3.0)
**Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, A-03) · Reviewers: n/a (solo delivery, R-13)
**Baseline:** v1.3.0, commit `89f949a2`
**Related:** [README](README.md) (decisions D-01…D-19) · [User Journey & Flow](User-Journey-and-Flow.md)

---

## 1. Executive summary

RONA v1.3.0 is finished and in production. It delivers a professional workflow (import → organise → cull → non-destructive edit → batch → export) entirely in the browser: no server, no account, no uploads. Its performance and privacy are strengths that **must not regress**.

The v2 revamp has four intentions:

1. **Restructure** the code base into a feature-based architecture with enforced boundaries, a React-free engine, and no duplicated utilities, so a new engineer can be productive in a day.
2. **Redesign** the UI with a **new visual identity that replaces** "Darkroom Instrument", built on a UI kit the team owns (shadcn on Base UI; no Radix, no TanStack), and ship it in **English and Indonesian**.
3. **Raise the floor** on accessibility (WCAG 2.2 AA), performance on mid-to-low devices, security (OWASP-aligned), and automated quality gates.
4. **Add features** that close the gaps already listed as "not built" in v1.3.0.

**Drivers (product owner, in priority order):** performance, maintainability, appearance. **Capacity:** one developer (A-03), so scope, sequencing and automation are planned around that constraint (§9.2).

The revamp is delivered **incrementally** on the live product. Existing user data (projects, sidecars, presets, settings) must keep working with zero manual steps.

## 2. Background and problem statement

### 2.1 Where we are

| Area         | v1.3.0 fact                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Stack        | React 19, TypeScript strict, Tailwind 4, Zustand 5, Radix primitives (16 packages), Vite 8, Vite PWA, `bun test`, Playwright |
| Architecture | Feature-Sliced Design, 7 layers, oxlint boundary rules (custom rules); no import cycles                                      |
| Engine       | WebGL2 and WebGPU renderers behind one `Renderer` interface; Canvas 2D fallback; LibRaw WASM; ONNX Runtime Web; workers      |
| Quality      | ≈ 200 unit tests in 28 files; one Playwright smoke test; **no visual-regression suite**                                      |
| Measured     | LCP 807 ms · CLS 0.00 · entry chunk 105 KB (32 KB gzip) · 10k-catalog open 337 ms · 26 MP ARW full demosaic ≈ 3.7 s          |
| Privacy      | Zero image-data egress; `connect-src 'self'`; cross-origin isolated; document-scoped CSP                                     |

### 2.2 Problems this revamp solves

Evidence comes from the code-graph report (309 files, 2,114 nodes, 191 communities) and the v1.3.0 product knowledge.

| ID   | Problem                                                                                                                                                               | Evidence                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| P-01 | **Central renderer coupling.** The two backends and the renderer interface are the most connected code.                                                               | Graph "god nodes": `WebGPURenderer` (34 edges), `RonaRenderer` (32), `Renderer` (20), `renderRecordToCanvas` (16) |
| P-02 | **Store mixed with persistence.** State slices, DB building and save scheduling share a module cluster.                                                               | Community `store/types.ts`: `useAppStore` with `buildProjectDB`, `flushProjectSave`, `persistNow` (cohesion 0.06) |
| P-03 | **Oversized components.** The viewer holds crop, mask and transform-pulse logic; the adjustment panel and AI operations are large, weakly cohesive clusters.          | Cohesion: `ImageViewer` 0.06, `AdjustmentPanel` 0.06, AI Image Ops 0.05                                           |
| P-04 | **Tangled modules.** Presets, export types and XMP live in one cluster.                                                                                               | Community `xmp.ts` (cohesion 0.06)                                                                                |
| P-05 | **Duplicated utilities.** `clamp01`, `makeCanvas` (3 copies), renderer lifecycle (`ensureRenderer` ×2), `u16` (ICC and JPEG-EXIF), colour-label constants.            | Graph community listings                                                                                          |
| P-06 | **Forbidden dependencies.** Radix (16 packages) and `@tanstack/react-virtual` conflict with decisions D-06 and D-07.                                                  | `package.json` community                                                                                          |
| P-07 | **Accessibility not proven to AA.** A Lighthouse score of 100 does not establish WCAG conformance; drag-only interactions and single-key shortcuts need alternatives. | Product knowledge §3.4, §14                                                                                       |
| P-08 | **No render-parity safety net.** Restructuring the engine without golden-image tests is unsafe.                                                                       | Product knowledge §18 (visual regression ⏳)                                                                      |
| P-09 | **Feature gaps.** XMP read-back, lens profiles, range masks, 100 MP+ streaming, Upright Full, soft-proofing, model-based Auto WB.                                     | Product knowledge §20                                                                                             |
| P-10 | **Demo seeding lives in `src/`.** Risk of shipping dev-only code to production.                                                                                       | Graph community "Demo Seeding"                                                                                    |
| P-11 | **Documentation drift.** Product knowledge and code disagree in places (e.g. Settings page vs dialog).                                                                | Graph vs. product knowledge                                                                                       |

## 3. Goals, non-goals and success metrics

### 3.1 Goals

| ID   | Goal                                                                                                                       | Maps to problems      |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| G-01 | A maintainable, feature-based code base that a new engineer can navigate and extend in ≤ 1 day.                            | P-01…P-05, P-10, P-11 |
| G-02 | A **new visual identity** on a coherent, owned UI kit, available in English and Indonesian and fast on mid-to-low devices. | P-06                  |
| G-03 | WCAG 2.2 AA conformance for all screens, including canvas-based editing tools.                                             | P-07                  |
| G-04 | **Measurable performance improvement** on low-end devices, no regression on desktop, and explicit budgets.                 | P-01, P-03            |
| G-05 | A security posture that keeps zero-egress and strengthens supply-chain and input handling.                                 | P-06                  |
| G-06 | Automated safety nets (golden-image, e2e, a11y, budgets) that make refactoring safe.                                       | P-08                  |
| G-07 | Close the highest-value feature gaps.                                                                                      | P-09                  |
| G-08 | Zero data loss and zero manual migration for existing users.                                                               | All                   |

### 3.2 Non-goals

- Any server, account, sync backend, or telemetry that transmits user content.
- Native or Electron builds; framework change (Vue and others were evaluated and rejected — D-01).
- Adobe pixel-parity; the tone/dehaze/clarity math stays a deliberate perceptual approximation.
- Rewriting the `training/auto-enhance-cnn/` Python project (out of scope, A-10). Only the **model delivery contract** (§7 FTR-009) is in scope.
- Content-aware fill, Sky mask, and server push notifications (see §8.3).

### 3.3 Success metrics

Performance thresholds were fixed after the P0 measurement (owner accepted 2026-09-19); see SRS §NFR (thresholds table) and `perf/baseline.json`. A **gate** fails CI, a **goal** is a release-train target.

| Metric                                                | Baseline (v1.3.0)                                         | v2 target                                                                                                           | Measured by                                 |
| ----------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Lighthouse Accessibility / Best Practices             | 100 / **92** (P0: CSP blocks an inlined font, audit F-15) | ≥ 100 / ≥ 100, **plus** manual WCAG 2.2 AA audit passed                                                             | Lighthouse CI, manual audit, AT test matrix |
| axe-core critical + serious violations                | not measured                                              | 0 on all screens                                                                                                    | Playwright + axe in CI                      |
| LCP (desktop Chromium, production)                    | 807 ms                                                    | ≤ 807 ms (gate ≤ 900 ms); low-end 2.63 s today: gate ≤ 2.9 s, goal ≤ 2.5 s                                          | Lighthouse CI                               |
| CLS                                                   | 0.00                                                      | ≤ 0.02                                                                                                              | Lighthouse CI                               |
| Initial JS on Welcome (gzip)                          | 229 KB (22 files; `index-*.js` alone is 4.5 KB)           | Gate ≤ 252 KB; per-chunk budgets; goal: drop Radix chunk (P2)                                                       | Bundle budget in CI                         |
| INP (p75, low-end profile)                            | not measured                                              | goal ≤ 200 ms; no gate until a real-device lab exists ([checklist](Real-Device-Perf-Checklist.md))                  | Trace-based perf test                       |
| Slider-drag main-thread scripting per frame           | not measured                                              | goal p95 ≤ 8 ms; no gate until measured on a real GPU (baseline invalid under SwiftShader)                          | Trace-based perf test                       |
| Grid scroll frame time (10k catalog, low-end profile) | not measured                                              | gate p95 ≤ 20 ms (baseline 19 ms), goal ≤ 16.7 ms                                                                   | Trace-based perf test                       |
| 10k-catalog open / incremental save                   | P0 (prod): 585 ms / ≈140 ms write (+3 s debounce)         | Gate ≤ 650 ms / ≤ 160 ms; goal ≤ 500 ms / ≤ 100 ms                                                                  | Stress script                               |
| RAW full demosaic (26 MP ARW)                         | ≈ 3.7 s                                                   | No regression                                                                                                       | Benchmark                                   |
| Memory                                                | < 2 GB desktop, < 1 GB mobile (target)                    | Same, enforced by a soak test                                                                                       | Soak test                                   |
| Import cycles                                         | **2** (P0 audit)                                          | 0 (ratchet in `scripts/guards-baseline.json`)                                                                       | CI                                          |
| Forbidden dependencies (Radix, TanStack)              | 17 packages                                               | 0                                                                                                                   | CI dependency guard                         |
| Render parity vs. v1.3.0 (golden images)              | no suite                                                  | Within agreed tolerance on the golden set, both GPU backends                                                        | Golden-image tests                          |
| Coverage floors                                       | guideline only                                            | engine/shared-lib ≥ 90%, stores ≥ 80%, hooks ≥ 70%, UI ≥ 60% (measured 2026-12-17: all but UI at 100%, UI at 42.7%) | `bun test` coverage                         |
| Locale coverage                                       | English only                                              | 100% of message keys present in English and Indonesian                                                              | CI completeness check                       |
| Crash-free session rate                               | target > 99%                                              | See Q-06 — measurement conflicts with zero-egress                                                                   | Opt-in diagnostics (Q-06)                   |
| Time to first merged PR for a new engineer            | not measured                                              | ≤ 1 working day                                                                                                     | Handover drill                              |

## 4. Constraints and locked decisions

The stack and process decisions in [README §3](README.md#3-locked-decisions) apply. Restated as product constraints:

| ID   | Constraint                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C-01 | React 19.3, TypeScript strict, Tailwind 4, Zustand, shadcn 4.21.0 on Base UI. No Radix. No TanStack.                                                               |
| C-02 | Feature-based structure; each feature exposes a public API; the engine is React-free.                                                                              |
| C-03 | WCAG 2.2 AA.                                                                                                                                                       |
| C-04 | Client-only. No network request may carry image data (`connect-src 'self'` stays).                                                                                 |
| C-05 | Existing user data opens without user action (§9).                                                                                                                 |
| C-06 | Browser support unchanged: Chrome/Edge 120+, Firefox 121+, Safari 17+ (macOS/iOS), Chrome Android 120+, iPadOS 17+. Degradation order WebGPU → WebGL2 → Canvas 2D. |
| C-07 | Offline-first: after first load, the shell, WASM and models work without a network.                                                                                |
| C-08 | The document-scoped CSP (never a site-wide header) and cross-origin isolation headers are preserved (v1.3.0 gotchas #1 and #2).                                    |

## 5. Users and personas

Personas 1–3 are carried over from v1.3.0. Personas 4–6 are added because the revamp targets them explicitly.

| #   | Persona                                     | Profile and needs                                                                                                          | Primary journeys |
| --- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| P1  | **Maya** — wedding photographer             | 3,000–5,000 RAWs per event; fast culling, batch sync, web + print export presets; ~80% desktop.                            | UJ-02            |
| P2  | **Rizky** — travel content creator          | Mobile-first, offline on flights, quick presets, fast social export; ~60% mobile.                                          | UJ-01, UJ-04     |
| P3  | **Dewi** — studio editor / lead             | Shared preset packs, XMP sidecar interop, snapshots, consistent naming; dual 4K desktop.                                   | UJ-03            |
| P4  | **Andi** — budget-device user               | 4 GB Android or an 8 GB laptop without a discrete GPU; needs graceful degradation and visible progress. (Defined in A-13.) | UJ-06            |
| P5  | **Sari** — keyboard and assistive-tech user | Uses keyboard only, screen reader, or magnification; needs every tool to be operable and announced.                        | UJ-05            |
| P6  | **Contributor / maintainer**                | Extends the code base or takes it over; needs clarity, guardrails and docs.                                                | UJ-09            |

## 6. Scope

### 6.1 Workstreams

| WS   | Workstream                 | Summary                                                                                          |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| WS-1 | Restructure                | Feature-based structure, engine extraction, store split, deduplication, hotspot decomposition.   |
| WS-2 | Design system and UI kit   | Evolved design tokens; shadcn on Base UI; custom domain controls; suite design-system Storybook. |
| WS-3 | Accessibility              | WCAG 2.2 AA across all screens and tools.                                                        |
| WS-4 | Performance                | Budgets, low-end profile, interaction optimisation.                                              |
| WS-5 | Security                   | OWASP-aligned hardening, supply chain, Trusted Types, model integrity.                           |
| WS-6 | Quality                    | Golden-image, e2e, axe, visual regression, performance CI.                                       |
| WS-7 | New features               | See §8.                                                                                          |
| WS-8 | Documentation and handover | This suite, ADRs, contributor guide, handover drill.                                             |

### 6.2 In scope / out of scope

| In scope                                                             | Out of scope                                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Everything under `src/`, `public/`, build/CI config, `e2e/`, `docs/` | `training/auto-enhance-cnn/` (Python) — except the model-delivery contract |
| Data compatibility and migration                                     | Server-side anything                                                       |
| A model-swap procedure (`MODEL_VERSIONS`) and integrity manifest     | New AI models trained in this cycle                                        |

## 7. Requirements

**Legend:** Priority = MoSCoW. Status = ✅ baseline exists and must be preserved · 🔧 exists, must change · 🆕 new. Acceptance criteria here are summaries; testable versions live in the SRS.

### 7.1 Architecture and code quality (`ARC`)

| ID          | Requirement                                                                                                                                                                                          | Pri    | Status | Goal / Problem    | Acceptance summary                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ----------------- | ----------------------------------------------------------------------------------------------------- |
| REQ-ARC-001 | Adopt a **feature-based structure** (ADR-0020, ADR-0053): `app/`, `features/<name>/` (one per page or modal), `core/`, `shared/`. Each feature exposes only its `routes.ts` / `index.ts` entry.      | Must   | 🔧     | G-01 / P-01…P-04  | Folder map approved in SDD; no deep imports across features.                                          |
| REQ-ARC-002 | Enforce import boundaries by lint: features do not import other features' internals; `shared` imports no feature; `core` (the engine) imports no React or DOM-UI code.                               | Must   | 🔧     | G-01              | Violations fail CI.                                                                                   |
| REQ-ARC-003 | Zero import cycles, enforced in CI.                                                                                                                                                                  | Must   | ✅     | G-01              | Cycle check step present and green.                                                                   |
| REQ-ARC-004 | Extract the render engine (renderers, shaders, retouch, LUT, histogram, brush raster, crop math, decoders, encoders) into a React-free `core/` (ADR-0058) with the `Renderer` interface as its seam. | Must   | 🔧     | G-01, G-06 / P-01 | Engine test suite runs without a DOM framework.                                                       |
| REQ-ARC-005 | Separate **state slices**, **persistence (db-sync)** and **DB schema** into distinct modules.                                                                                                        | Must   | 🔧     | G-01 / P-02       | No slice imports persistence; persistence subscribes to the store.                                    |
| REQ-ARC-006 | Remove duplicated utilities (`clamp01`, `makeCanvas`, renderer lifecycle, `u16`, colour-label constants, and any others found by a duplicate scan).                                                  | Must   | 🔧     | G-01 / P-05       | Duplicate-scan report is clean; single implementation per utility.                                    |
| REQ-ARC-007 | Decompose hotspots: `ImageViewer` (per tool), `AdjustmentPanel` (per panel), the `xmp` module (presets / export / sidecar), and AI image operations (per operation).                                 | Must   | 🔧     | G-01 / P-03, P-04 | No component/module above the agreed size guideline without an ADR waiver.                            |
| REQ-ARC-008 | Demo seeding is development-only and absent from production bundles.                                                                                                                                 | Must   | 🔧     | G-01 / P-10       | Bundle analysis shows no seeding code.                                                                |
| REQ-ARC-009 | Routing uses typed path URLs with history integration (amended by ADR-0020: the lightweight wouter router, no TanStack); lazy-loaded screens; browser back works; a refresh restores the screen.     | Should | 🔧     | G-01, C-01        | All screens reachable and restorable; Back/Forward behave.                                            |
| REQ-ARC-010 | Replace `@tanstack/react-virtual` with an in-repo virtualisation core (grid and filmstrip) that is pure TypeScript with a thin React hook.                                                           | Must   | 🔧     | C-01 / P-06       | 10k-image grid renders ≤ 60 DOM item nodes (baseline ≈ 44) at 60 fps scroll on the reference profile. |

### 7.2 UI kit and design system (`UIK`, `DSN`)

| ID          | Requirement                                                                                                                                                                                                                                                                                                                                                                        | Pri    | Status | Goal / Problem    | Acceptance summary                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ----------------- | ---------------------------------------------------------------------------------------------- |
| REQ-UIK-001 | Use **shadcn 4.21.0 on Base UI**; remove all Radix packages; add a CI guard forbidding `radix-ui` and `@radix-ui/*`.                                                                                                                                                                                                                                                               | Must   | 🔧     | G-02 / P-06       | `pnpm ls` shows no Radix; guard test present.                                                  |
| REQ-UIK-002 | Publish a **component ownership matrix** covering all 16 current Radix primitives and every wrapper: Base UI, native HTML, or custom — with rationale.                                                                                                                                                                                                                             | Must   | 🆕     | G-02              | Matrix approved in UI/UX spec and SDD.                                                         |
| REQ-UIK-003 | Build **custom domain controls** as first-class components: adjustment slider (commit-on-release, keyboard step, numeric entry, reset), colour wheel, histogram-drag zones, curve, crop and mask gizmos.                                                                                                                                                                           | Must   | 🔧     | G-02, G-03        | Property tests prove the committed value equals the last input value (v1.3.0 stale-value bug). |
| REQ-UIK-004 | Every UI-kit and domain control is documented in the **suite design system's Storybook** (ADR-0054, none in this repository); accessibility is checked by axe in e2e.                                                                                                                                                                                                              | Should | 🆕     | G-02, G-06 (A-08) | Story exists for every exported component; axe e2e passes.                                     |
| REQ-DSN-001 | Replace "Darkroom Instrument" with a **new visual identity** (palette, typography, shape, motion, mark) defined in the UI/UX spec. Keep the token _architecture_ (CSS variables mapped through `@theme inline`) so themes stay swappable; token names and values may change.                                                                                                       | Must   | 🔧     | G-02 (A-02)       | Identity approved by the product owner; token map and rationale recorded in the UI/UX spec.    |
| REQ-DSN-002 | Dark and Light themes, both meeting AA; a pre-paint script prevents theme flash.                                                                                                                                                                                                                                                                                                   | Must   | ✅     | G-03              | Contrast audit passes in both themes.                                                          |
| REQ-DSN-003 | Two layouts (ADR-0042 as amended): desktop needs at least 1024 px of width **and** a fine pointer; everything else, tablets included, gets the phone layout.                                                                                                                                                                                                                       | Must   | ✅     | G-02              | Visual regression baselines per layout.                                                        |
| REQ-DSN-004 | Define a motion language for the new identity; all motion (CSS and JS) honours the in-app **Reduce animations** switch (Settings ▸ Appearance, off by default; fades stay, movement and scaling go); the OS `prefers-reduced-motion` setting counts too, and the switch only adds to it (ADR-0038, amended); `<ViewTransition>` is used only where the switch is respected.        | Should | 🔧     | G-03              | Reduced-motion e2e test passes.                                                                |
| REQ-DSN-005 | Theme (light/dark) and accent choice persist. **Stored v1.x preference values must still load** and map onto the new theme (theme, accent ids blue/violet/emerald/rose, GPU backend, preview size, shortcut overrides, panel state). The accents offered are Teal, Ember and Blue; any other stored id maps to Ember. A stored value of the removed density preference is ignored. | Must   | 🔧     | G-02, G-08        | Migration test with v1.x localStorage fixtures.                                                |
| REQ-DSN-006 | Brand assets follow the new identity: mark/logo, favicon, PWA icons (192/512 and maskable), apple-touch icon, splash, manifest and `theme-color` meta. Source assets are delivered in `docs/assets/brand` (UI/UX spec §2).                                                                                                                                                         | Should | 🆕     | G-02              | Icons produced by script; manifest validated.                                                  |
| REQ-DSN-007 | Simplify the Edit panel **information architecture** (progressive disclosure): Light open by default; Color Mix and Grading grouped under Color; Healing and Profile as Edit sections; Edit/Crop/Masking/Presets in a tool rail, shown as a row in the right panel; Info (default)/History/Sets/Snapshots as left-panel tabs. No feature is removed.                               | Should | 🔧     | G-02 (DP-3)       | IA approved in UI/UX spec §5.2; every v1.3.0 tool remains reachable in ≤ 2 interactions.       |

### 7.3 Accessibility (`A11Y`) — WCAG 2.2 AA

| ID           | Requirement                                                                                                                                                                                                                                                                                            | Pri    | Status | WCAG SC                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ | --------------------------------- |
| REQ-A11Y-001 | All screens and dialogs conform to WCAG 2.2 Level AA (Welcome, Library, Develop, Compare, Import, Export, Sync, Enhancement, Settings).                                                                                                                                                                | Must   | 🔧     | All A/AA                          |
| REQ-A11Y-002 | Every **drag-based interaction** has a non-drag alternative: sliders (keys, numeric field), histogram zones, crop handles (arrow nudge + numeric), gradient/radial gizmos (numeric fields), clone/heal source, collection and photo reordering ("Move up/down"), pinch/swipe (buttons). See UJ doc §6. | Must   | 🆕     | 2.5.7                             |
| REQ-A11Y-003 | Pointer targets are ≥ 24×24 CSS px at minimum (mobile recommended 44–48 px as today), with the spacing exception documented per case.                                                                                                                                                                  | Must   | 🔧     | 2.5.8                             |
| REQ-A11Y-004 | Focused elements are never fully hidden by sticky UI (navbar, filmstrip, bottom sheets, toasts, drawers).                                                                                                                                                                                              | Must   | 🆕     | 2.4.11                            |
| REQ-A11Y-005 | Help/support entry points appear in a consistent place across screens; information already entered (e.g. export settings, metadata) is not requested again in the same flow.                                                                                                                           | Should | 🆕     | 3.2.6, 3.3.7                      |
| REQ-A11Y-006 | Canvas-based tools expose accessible names, descriptions and **live announcements** of value changes; the histogram has a text summary (clipping, dominant range).                                                                                                                                     | Must   | 🆕     | 1.1.1, 1.3.1, 4.1.3               |
| REQ-A11Y-007 | Everything is keyboard-operable with a logical focus order, no traps, and visible focus. Single-character shortcuts can be **turned off or remapped** (Settings), and are inactive while typing.                                                                                                       | Must   | 🔧     | 2.1.1, 2.1.2, 2.1.4, 2.4.3, 2.4.7 |
| REQ-A11Y-008 | Text contrast ≥ 4.5:1; UI-component and graphical-object contrast ≥ 3:1, in both themes, including amber-on-graphite and cyan focus rings.                                                                                                                                                             | Must   | ✅     | 1.4.3, 1.4.11                     |
| REQ-A11Y-009 | Reduced motion is honoured everywhere, including JS animation.                                                                                                                                                                                                                                         | Must   | ✅     | 2.3.3 (AAA guide), user need      |
| REQ-A11Y-010 | An assistive-technology test matrix is defined and run per release: NVDA (Firefox/Chrome), VoiceOver (Safari macOS/iOS), TalkBack (Chrome Android).                                                                                                                                                    | Should | 🆕     | —                                 |
| REQ-A11Y-011 | Non-canvas UI works at 200% text zoom, reflows at 320 CSS px width where the content is not two-dimensional by nature, and tolerates WCAG text-spacing overrides.                                                                                                                                      | Should | 🆕     | 1.4.4, 1.4.10, 1.4.12             |

_Not applicable:_ 3.3.8 Accessible Authentication (no login exists). Criterion 4.1.1 Parsing is obsolete in WCAG 2.2.

### 7.4 Performance (`PRF`)

| ID          | Requirement                                                                                                                                                                                                                                                  | Pri    | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------ |
| REQ-PRF-001 | No regression against every baseline in §3.3 without an approved exception.                                                                                                                                                                                  | Must   | ✅     |
| REQ-PRF-002 | Define a **low-end reference profile** (A-13) and enforce budgets on it in CI: LCP, INP, CLS, main-thread time, JS heap, transfer size.                                                                                                                      | Must   | 🆕     |
| REQ-PRF-003 | Slider drag and canvas interaction stay within the per-frame budget (§3.3); hot paths (render, histogram sampling, overlays) stay outside React reconciliation (rAF-coalesced, selector-scoped).                                                             | Must   | 🔧     |
| REQ-PRF-004 | Memory: < 2 GB desktop, < 1 GB mobile; LRU caches and texture pools remain bounded; a 10-minute soak test shows no unbounded growth.                                                                                                                         | Must   | ✅     |
| REQ-PRF-005 | Bundle budgets: entry chunk, per-route chunks, locale chunks and lazy vendors (ORT, LibRaw, UTIF, exifreader) have size limits enforced in CI.                                                                                                               | Should | 🆕     |
| REQ-PRF-006 | **Measurable improvement** over the P0 baseline on the low-end profile for at least: grid scroll frame time, slider-drag scripting time, and open-project-to-interactive time (targets fixed after P0). Performance is the top-ranked driver of this revamp. | Must   | 🆕     |

### 7.5 Security (`SEC`)

| ID          | Requirement                                                                                                                                                                                                                                                                                               | Pri    | Status |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| REQ-SEC-001 | Preserve the v1.3.0 posture: strict document-scoped CSP, COOP/COEP/CORP, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, Permissions-Policy, HSTS, `robots` disallow.                                                                                                                                  | Must   | ✅     |
| REQ-SEC-002 | Map controls to **OWASP ASVS 5.0** at **Level 1 for all applicable requirements and Level 2 for file/input handling, configuration, dependency and privacy controls**, and to the OWASP Top 10 (2025), with an honest "not applicable — no backend" list (A-07). No enterprise compliance regime applies. | Must   | 🆕     |
| REQ-SEC-003 | Adopt **Trusted Types** (enabled by React 19.3 integration) after compatibility testing with LibRaw's Emscripten glue and ONNX Runtime; ship in report-only mode first.                                                                                                                                   | Should | 🆕     |
| REQ-SEC-004 | Verify **model integrity**: SHA-256 manifest checked before an ONNX session is created; fail closed to the heuristic path.                                                                                                                                                                                | Should | 🆕     |
| REQ-SEC-005 | Supply chain: pinned lockfile, `bun audit` gate, SBOM (CycloneDX) per release, and a **forbidden-dependency guard** (Radix, TanStack).                                                                                                                                                                    | Must   | 🔧     |
| REQ-SEC-006 | Parser hardening is preserved and covered by property/fuzz tests: TIFF IFD cycles and dimension bombs, XMP, `.cube`/`.3dl`, preset JSON, sidecars, masks.                                                                                                                                                 | Should | 🔧     |
| REQ-SEC-007 | An automated test proves **zero egress**: no request other than same-origin static assets during import → edit → export.                                                                                                                                                                                  | Must   | 🆕     |
| REQ-SEC-008 | **Export privacy:** exports omit location data by default and show a warning when it is included; copyright is always written, and camera info (camera, lens, exposure, date) and location are two independent switches. Behaviour change from v1.3.0 (Q-18).                                             | Should | 🔧     |

### 7.6 Data and compatibility (`DAT`)

| ID          | Requirement                                                                                                                                                                                                             | Pri    | Status |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| REQ-DAT-001 | v2 opens every v1.x artefact unchanged: `.rona-db.json` (single-file and sharded), OPFS databases, `.rona.json` and `.xmp` sidecars, presets, export presets, localStorage keys, IndexedDB stores, Cache Storage names. | Must   | ✅     |
| REQ-DAT-002 | Add an explicit **schema version** and forward migrations. Before any migration write, create a backup; recover from `.bak` on corruption.                                                                              | Must   | 🆕     |
| REQ-DAT-003 | Provide a **rollback path**: the previous production build stays reachable for N releases (A-04) and v2 never writes a format v1.3 cannot read until the user confirms the upgrade.                                     | Should | 🆕     |
| REQ-DAT-004 | Sidecar interoperability through XMP (`crs:*` mapping, unmodelled-value echo rules) is unchanged.                                                                                                                       | Must   | ✅     |
| REQ-DAT-005 | The versioned model-cache mechanism (`MODEL_VERSIONS`) is preserved and documented in the model-update runbook.                                                                                                         | Must   | ✅     |

### 7.7 Testing (`TST`), developer experience (`DEV`), i18n (`I18`), PWA (`PWA`)

| ID          | Requirement                                                                                                                                                                                                | Pri    | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| REQ-TST-001 | **Golden-image render tests** for both WebGL2 and WebGPU, created from v1.3.0 output **before** engine refactoring starts, with documented tolerance.                                                      | Must   | 🆕     |
| REQ-TST-002 | Playwright e2e for the critical journeys (UJ-01, UJ-02, UJ-04, UJ-05, UJ-07, UJ-08) plus coverage floors from §3.3.                                                                                        | Must   | 🔧     |
| REQ-TST-003 | axe-core runs in e2e on every screen and dialog state.                                                                                                                                                     | Must   | 🆕     |
| REQ-TST-004 | Visual regression for UI (per breakpoint and theme) via Storybook or Playwright screenshots.                                                                                                               | Should | 🆕     |
| REQ-TST-005 | Performance checks in CI on the low-end profile (Lighthouse CI plus a trace-based interaction test).                                                                                                       | Should | 🆕     |
| REQ-DEV-001 | `bun install && bun run dev` works on a clean machine; a contributor guide covers structure, "add a feature slice", "add a UI component", "update a model", and the gotchas list.                          | Must   | 🔧     |
| REQ-DEV-002 | Every structural decision is an ADR; documents in `docs/` have owners and are updated in the same PR as the change.                                                                                        | Must   | 🆕     |
| REQ-DEV-003 | Keep Conventional Commits, lefthook pre-commit (oxlint, `bun fmt`, typecheck) and `bun run ci`.                                                                                                            | Should | ✅     |
| REQ-I18-001 | **i18n architecture:** all user-facing strings come from typed message catalogues (no literals in components); locale chunks are lazy-loaded and cached for offline use.                                   | Must   | 🆕     |
| REQ-I18-002 | **Two locales at launch: English (default fallback) and Indonesian.** Initial locale comes from the browser language; switchable in Settings without reload; the choice persists.                          | Must   | 🆕     |
| REQ-I18-003 | Correct language metadata: `<html lang>` follows the active locale and mixed-language content is marked (WCAG 3.1.1, 3.1.2).                                                                               | Must   | 🆕     |
| REQ-I18-004 | Layouts tolerate longer strings (pseudo-locale test at +30–40%) with no clipped essential text; **100% key coverage in both locales is a release gate**.                                                   | Must   | 🆕     |
| REQ-I18-005 | Locale-aware formatting for counts, dates and file sizes; **photographic notation** (ƒ/2.8, 1/250 s, ISO, mm, EV) stays locale-invariant; numeric inputs accept both `.` and `,` as the decimal separator. | Must   | 🆕     |
| REQ-I18-006 | Geographic coordinate entry stays locale-invariant (decimal degrees with `.`) and is documented in the field help, so a "lat, lon" pair is never ambiguous with the Indonesian decimal comma.              | Should | 🔧     |
| REQ-PWA-001 | Offline-first behaviour preserved. Service-worker updates must **not** swap the app mid-edit: show an "update ready" notice and apply on next project open or explicit reload.                             | Should | 🔧     |

## 8. New features

### 8.1 Prioritised backlog (proposal — A-01)

| ID          | Feature                                                                                                                                                                                                                                                                     | Pri    | Persona | Notes / dependencies                                                                            |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- | ----------------------------------------------------------------------------------------------- |
| REQ-FTR-001 | **XMP read-back at import**: read `crs:*` develop settings from existing `.xmp` sidecars and map to `EditSettings` (best effort, same rules as write).                                                                                                                      | Must   | P3      | Reuses v1.3.0 mapping; needs round-trip tests; hybrid workflows with other editors.             |
| REQ-FTR-002 | **Range masks**: colour-range and luminance-range masks, combinable with existing compound-mask modes (New/Add/Subtract/Intersect).                                                                                                                                         | Should | P1, P3  | New shader pass; counts toward the 8-mask limit; keyboard-operable pickers.                     |
| REQ-FTR-003 | **Lens-profile auto-correction**: distortion, CA and vignetting from a lens database.                                                                                                                                                                                       | Should | P1      | Needs an **open-licensed lens database** (licence review — Q-03); profile data cached offline.  |
| REQ-FTR-004 | **100 MP+ texture streaming / tiled render** for very large images.                                                                                                                                                                                                         | Should | P1      | Engine-level; depends on REQ-ARC-004 and golden tests.                                          |
| REQ-FTR-005 | **Upright Full** (automatic perspective).                                                                                                                                                                                                                                   | Could  | P1      | Needs a full homography path; the current keystone model has two scalars.                       |
| REQ-FTR-006 | **Model-based Auto White Balance** (colour-constancy model).                                                                                                                                                                                                                | Could  | P2      | Needs a model and dataset; training out of scope (A-10) → depends on delivery contract FTR-009. |
| REQ-FTR-007 | **Soft-proofing** for print.                                                                                                                                                                                                                                                | Could  | P1      | Colour management is matrix-based today; ICC transform work needed.                             |
| REQ-FTR-008 | **"Copy diagnostics"** for bug reports: a local, user-initiated text bundle (versions, browser, GPU backend, settings) — nothing is sent.                                                                                                                                   | Should | All     | Privacy-preserving support channel (Q-06).                                                      |
| REQ-FTR-009 | **Model delivery contract**: versioned model manifest, integrity hashes (REQ-SEC-004), and a documented swap procedure so a retrained CNN can ship without app changes.                                                                                                     | Should | P2      | Keeps `PARAM_ORDER` / `PARAM_SPEC` contract test between the app and the training project.      |
| REQ-FTR-010 | **RAW rendering quality (Process Version 2)**: RAWs render scene-referred and linear (camera matrix, as-shot white balance, baseline exposure) through a bundled camera profile, close to the camera's own rendering, with Temp/Tint shown around the file's as-shot white. | Must   | R5      | ADR-0022…0024; non-RAW output unchanged.                                                        |
| REQ-FTR-011 | **AI agent connection (MCP)**: an opt-in, loopback-only bridge (Settings ▸ MCP) lets any MCP-capable AI agent list photos, edit, mark and export, with confirmation for destructive actions; the one exception to zero egress (ADR-0047).                                   | Could  | R5      | `mcp/`, `src/app/services/mcp-bridge/`; ten tools, undoable.                                    |

Shipped beyond this backlog: tone curve (ADR-0052) and a Global colour-grading wheel; camera profiles and `.cube`/`.3dl` LUTs; Smart Preview (ADR-0050) and full-resolution zoom (ADR-0051); the shared `.creative-suite.json` catalog with NATA and KALA (ADR-0045); finished edits journaled so they survive a tab that dies; imports and exports queued one after another; an export never replaces an original (it takes a numbered name); a photo imported into a folder project from outside is copied into the folder; rename a project from the recent list; Help and GitHub buttons; Install RONA in Settings.

### 8.2 Accessibility-driven additions (delivered under §7.3, listed here for visibility)

Keyboard/numeric control for crop, gradients and clone/heal; live value announcements; histogram text summary; shortcut disable/remap; "Move up/down" for reordering.

### 8.3 Explicitly deferred (Won't this cycle)

| Item                         | Reason                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| Content-aware (texture) fill | Large research effort; Poisson heal already ships.                  |
| Sky mask                     | Deliberately removed in v1.1.0 (heuristic, not model-backed).       |
| Server push notifications    | Requires a backend; violates client-only.                           |
| DNG export of applied edits  | Incoherent with a display-referred pipeline (v1.3.0 decision, §11). |

## 9. Compatibility, migration and rollout

### 9.1 Principles

1. **No breaking change** for production users (A-04, C-05).
2. **Strangler approach:** new modules replace old ones behind stable seams (the `Renderer` interface, store selectors, feature public APIs); each merge leaves the app shippable.
3. **Prove before you move:** golden-image tests and data-compat tests exist _before_ the code they protect is refactored.

### 9.2 Delivery plan (one developer — A-03)

The plan is sequenced for **one developer**, driven by **performance first, then maintainability, then appearance**. Effort figures are **planning estimates (±30–40%)**; they are recalibrated at the end of P0 from measured velocity.

**Working rules for solo delivery**

1. **CI is the reviewer.** Every guardrail (cycles, forbidden dependencies, budgets, axe, golden images, locale completeness) is automated so quality does not depend on a second pair of eyes.
2. **Touch each component once.** Because the design is _replaced_ and Radix/TanStack are _removed_, each component is migrated in a single pass: new kit primitive + new visuals + extracted strings (en/id) + accessibility behaviour + story/test.
3. **Trunk-based with short-lived branches** and build-time feature flags; nothing half-built reaches users.
4. **Time-box** each phase; when a box is exhausted, apply the cut lines below instead of extending.
5. **Lightweight ADRs** (one paragraph each) for every structural decision, so the project stays handover-ready.

| Phase | Release | Name                                                | Effort (weeks, 1 dev) | Exit gate                                                                                                                                                                                        |
| ----- | ------- | --------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P0    | —       | Baseline and guardrails                             | 3                     | Baselines measured and §3.3 TBC values fixed; golden-image suite green on v1.3.0; data-compat fixtures captured; CI guards live; shadcn 4.21.0 verified; code audit vs. these docs done.         |
| P1    | R1      | Restructure and performance foundation              | 10–12                 | Feature-based structure; engine extracted; store/persistence split; duplicates removed; hotspots decomposed; in-repo virtual grid; hot paths outside React; parity tests green; perf gain shown. |
| P2    | R2      | New identity, UI kit, i18n infrastructure           | 14–18                 | Radix and TanStack gone; every component migrated once (kit + visuals + strings + a11y); new identity live in production (no canary channel, A-15); preference migration proven.                 |
| P3    | R3      | Accessibility audit, performance tuning, Indonesian | 6–8                   | WCAG 2.2 AA audit passed; low-end budgets green; Indonesian at 100% coverage and reviewed; AT matrix (reduced set) run.                                                                          |
| P4    | R4      | Hardening, XMP read-back, release                   | 5–7                   | Trusted Types report-only clean; SBOM and audit clean; upgrade/rollback rehearsed; XMP read-back shipped; docs and handover drill done.                                                          |

**Core total: about 38–48 weeks (roughly 9–11 months).** Optional features (REQ-FTR-002…007) are **not** included; each adds an estimated 4–8 weeks after R4.

**Cut lines if time runs short (in this order)**

1. Storybook coverage narrowed to the custom domain controls and the most-used components (REQ-UIK-004).
2. Could-level features stay deferred (FTR-005, 006, 007); Should-level features move after R4 (FTR-002, 003, 004).
3. Assistive-technology matrix reduced to NVDA + VoiceOver (REQ-A11Y-010).
4. Trusted Types stays in report-only mode (REQ-SEC-003).

**Never cut:** golden-image tests, data-migration and compatibility tests, the forbidden-dependency guard, zero-egress test, and WCAG 2.2 AA on the core flow (import → edit → export).

### 9.3 Release strategy

- **No canary channel** (A-15): releases go straight to production.
- **Staged cutover:** production switches only after gates pass; the previous build stays available at a stable alternate URL for N releases (A-04).
- **Feature flags:** build-time flags for unfinished features; nothing partially built reaches users.
- **Update UX:** REQ-PWA-001 (no mid-edit swaps).

## 10. Risks

| ID   | Risk                                                                                                           | Likelihood | Impact   | Mitigation                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------- | ---------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| R-01 | Render regressions while extracting the engine.                                                                | Medium     | High     | REQ-TST-001 before refactor; refactor behind the `Renderer` interface; both GPU backends in CI.                 |
| R-02 | Base UI behaviour differs from Radix (composition via `render`, controlled-state rules, focus/portal details). | High       | Medium   | Component-by-component migration; Storybook interaction tests; ownership matrix; migrate leaf components first. |
| R-03 | Custom slider/gizmo bugs (stale values, drift, touch conflicts).                                               | Medium     | High     | Property-based tests on commit semantics; keyboard and touch e2e; Storybook stress stories.                     |
| R-04 | Data-migration bug corrupts a user's database.                                                                 | Low        | Critical | Backup before write; `.bak` recovery; fixtures from real v1.x projects; dry-run mode; rollback build.           |
| R-05 | Trusted Types breaks WASM glue (LibRaw uses dynamic code generation) or ORT.                                   | Medium     | Medium   | Report-only first; targeted policy; never weaken CSP with `'unsafe-eval'`.                                      |
| R-06 | CSP/COOP/COEP header regression silently breaks RAW decode in production.                                      | Low        | High     | Post-deploy check (`crossOriginIsolated === true`, RAW smoke test); document-scoped CSP kept; header tests.     |
| R-07 | Timeline slips because the UI kit swap touches every screen.                                                   | Medium     | Medium   | Leaf-first migration; canary; cut Could-level features first.                                                   |
| R-08 | Canvas tools remain inaccessible despite good intent.                                                          | Medium     | High     | A11Y-002/006 designed with users of assistive tech; AT matrix; numeric alternatives for every gizmo.            |
| R-09 | Safari/Firefox differences (OPFS-only mode, OffscreenCanvas-WebGL2) surface late.                              | Medium     | Medium   | Cross-browser e2e from P0; keep the in-process export fallback.                                                 |
| R-10 | Documents are based on a summary and a graph, not on the source; details differ from code.                     | High       | Medium   | Phase 0 code audit; every doc has a "verified against code" checkbox; "code wins" rule.                         |
| R-11 | Pinned `shadcn@4.21.0` is unavailable or behaves differently from documentation.                               | Low        | Low      | Verify in P0; ADR records the actual pinned version.                                                            |
| R-12 | PWA auto-update replaces the app during an edit session.                                                       | Medium     | Medium   | REQ-PWA-001.                                                                                                    |
| R-13 | **Single-developer risk:** overload, no reviewer, and knowledge concentrated in one person.                    | High       | High     | Automation as reviewer (A-15); time-boxed phases and cut lines (§9.2); lightweight ADRs; handover drill in P4.  |
| R-14 | Replacing the design while migrating the kit and adding i18n multiplies rework if done in separate passes.     | Medium     | Medium   | "Touch each component once" rule (§9.2); design decisions frozen before P2 starts (Q-11…Q-13).                  |
| R-15 | Indonesian translation drifts or is inconsistent (terminology for photo-editing concepts).                     | Medium     | Low      | Glossary of terms per locale; completeness gate in CI; owner review (A-16).                                     |

## 11. Dependencies

- Hosting supports the required response headers (Firebase config exists; mirror elsewhere).
- Access to real v1.x projects (or anonymised fixtures) for migration tests.
- Licence review for any lens database (Q-03).
- A device lab or emulation profile for the low-end reference (A-13).

## 12. Traceability preview

| Goal | Requirements                          | Journeys (see doc 02)      |
| ---- | ------------------------------------- | -------------------------- |
| G-01 | ARC-001…010, DEV-001…003              | UJ-09                      |
| G-02 | UIK-001…004, DSN-001…007, I18-001…006 | UJ-01, UJ-03, UJ-04, UJ-10 |
| G-03 | A11Y-001…011                          | UJ-05                      |
| G-04 | PRF-001…006                           | UJ-02, UJ-06               |
| G-05 | SEC-001…008, FTR-008, FTR-009         | UJ-07, UJ-08               |
| G-06 | TST-001…005                           | All                        |
| G-07 | FTR-001…009                           | UJ-02, UJ-03               |
| G-08 | DAT-001…005, PWA-001                  | UJ-07, UJ-08               |

## 13. Assumptions and open questions

### 13.1 Assumptions (apply unless the product owner overrides)

| ID   | Assumption                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-01 | The MoSCoW feature priorities in §8.1 are a proposal built from the v1.3.0 "not built" list.                                                                                                                                                      |
| A-02 | The redesign **replaces** the current visual identity (confirmed). Inputs received: reference = a cloud photo editor, balanced dark/light, name RONA stays, logo designed by us. Result: identity "Calm Light" in doc 03 (awaiting review, Q-17). |
| A-03 | **One developer** (confirmed). Timeline is derived in §9.2 (≈ 9–11 months core). A deadline has not been given (Q-02).                                                                                                                            |
| A-04 | **No breaking change** for production data (confirmed); automatic, backward-compatible migration; the previous build stays reachable for **N = 2** releases.                                                                                      |
| A-05 | Browser targets are unchanged (confirmed, C-06).                                                                                                                                                                                                  |
| A-06 | The UI ships in **English and Indonesian** (confirmed); English is the fallback locale.                                                                                                                                                           |
| A-07 | **No enterprise or regulatory client** (confirmed). Security target: ASVS 5.0 Level 1 for applicable items and Level 2 for file/input, configuration, dependency and privacy controls.                                                            |
| A-08 | bun (pnpm until 2026-12-16; `bun test` replaced Vitest on 2026-12-17), Playwright retained; additional tooling may be added (confirmed): Storybook, screenshot-based visual regression, axe-core, size-limit, Lighthouse CI.                      |
| A-09 | Deliverables: eight documents plus this index, delivered in batches (confirmed).                                                                                                                                                                  |
| A-10 | `training/auto-enhance-cnn/` is out of scope; only the model delivery contract is in scope.                                                                                                                                                       |
| A-11 | No in-app telemetry of any kind (privacy pillar).                                                                                                                                                                                                 |
| A-12 | These documents **are** the current `docs/` set. The older PRD, TDD, Architecture, Design, UID, and Implementation Status files were deleted at P4.4 (Q-04) and are not referenced from here.                                                     |
| A-13 | Low-end reference profile: Android ~4 GB RAM (Snapdragon 6-series class) and an 8 GB laptop without a discrete GPU; CPU throttled 4× in lab tests.                                                                                                |
| A-14 | UI-kit approach: shadcn (Base UI) for standard components + custom domain controls (slider family, colour wheel, curve, gizmos).                                                                                                                  |
| A-15 | Because the team is one person, automation replaces review: all quality gates run via `bun run ci`, **locally only** — there is no CI service configured for this repo, and no canary channel; releases go straight to production (2026-09-23).   |
| A-16 | Indonesian copy uses a **casual** register ("kamu", no slang); the product owner reviewed the glossary and strings and signed off (Q-16, P3 Batch 3.4).                                                                                           |

### 13.2 Open questions

| ID   | Question                                                                                                                                                                                                                                                                                  | Blocks               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Q-01 | **Resolved 2026-09-19:** no additional features requested yet; the §8.1 backlog stays a proposal.                                                                                                                                                                                         | —                    |
| Q-02 | **Resolved 2026-09-19:** no deadline given; the estimate in §9.2 (≈ 9–11 months, one developer) stands as the plan of record.                                                                                                                                                             | —                    |
| Q-03 | Is an open-licensed lens database acceptable (licence review), or should FTR-003 be dropped?                                                                                                                                                                                              | REQ-FTR-003          |
| Q-04 | **Resolved 2026-09-23 (P4.4):** deleted — the old `docs/` set predated the revamp and had drifted from the shipped code; this document set was promoted to `docs/*.md` as the live source of truth in its place.                                                                          | Housekeeping         |
| Q-05 | **Resolved (P0 audit):** `shadcn@4.21.0` confirmed to exist and pinned; ADR-0006 pins it.                                                                                                                                                                                                 | —                    |
| Q-06 | **Partly resolved:** FTR-008 "Copy diagnostics" shipped (`src/features/diagnostics/`) — a user-initiated, local text bundle, nothing sent. Still open: how adoption/crash-free _aggregate_ metrics get measured without telemetry (hosting-level aggregates only, proposed, not decided). | §3.3                 |
| Q-07 | **Resolved 2026-09-19:** Settings is a **dialog**.                                                                                                                                                                                                                                        | —                    |
| Q-08 | **Moot as of P4.4:** the old `docs/PRD.md`/`docs/TDD.md` were reviewed before deletion (Q-04); this document is now the canonical `docs/PRD.md`.                                                                                                                                          | Content completeness |
| Q-11 | **Partly resolved:** reference app is a cloud photo editor; no screenshots of the current UI were supplied (not required for a full replacement).                                                                                                                                         | —                    |
| Q-12 | **Resolved 2026-09-19:** the name **RONA** stays; the logo is new (designed in doc 03 §2, review Q-17).                                                                                                                                                                                   | —                    |
| Q-13 | **Resolved 2026-09-19:** dark and light have equal weight; first-run theme follows the OS.                                                                                                                                                                                                | —                    |
| Q-14 | **Resolved:** register is casual; the product owner reviewed the Indonesian copy (A-16).                                                                                                                                                                                                  | —                    |
| Q-15 | Add a **photo background option** (Auto / black / neutral grey / white)? (Could)                                                                                                                                                                                                          | UI/UX §11            |
| Q-16 | **Resolved (P3 Batch 3.4):** owner reviewed and signed off the Indonesian glossary and tone examples (UI/UX §8).                                                                                                                                                                          | —                    |
| Q-17 | **Resolved 2026-09-20:** owner approved the concept renders and the mark; design freeze in effect for P2.                                                                                                                                                                                 | —                    |
| Q-18 | **Resolved (P4.3):** export omits GPS by default (`ExportSettings.includeLocation`, default `false`); opt-in switch with warning shipped.                                                                                                                                                 | —                    |

## 14. Glossary

See the v1.3.0 glossary for RONA terms. Additional terms: **Strangler migration** — replacing a system piece by piece behind stable seams; **Golden image** — a reference render used to detect visual regressions; **Public API** — the `index.ts` of a feature, the only import target for other modules; **Ownership matrix** — table stating, per UI primitive, whether it comes from Base UI, native HTML, or custom code.

## 15. Revision history

| Version | Date       | Change                                                                                                                                                                                                                                               |
| ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft from `PRODUCT_KNOWLEDGE.md` v1.3.0 and `GRAPH_REPORT.md` (`89f949a2`).                                                                                                                                                                   |
| 0.2     | 2026-09-19 | Applied owner answers: redesign replaces identity (A-02, REQ-DSN-001/005/006); one developer and new delivery plan (A-03, §9.2, R-13…15); English + Indonesian (A-06, REQ-I18-001…006); ASVS levels (A-07); performance-first drivers (REQ-PRF-006). |
| 0.3     | 2026-09-19 | Applied design answers (cloud photo editor reference, balanced themes, name stays, casual Indonesian, Settings dialog, no deadline). Added REQ-DSN-007, Q-15…17; resolved Q-02, 07, 11–13.                                                           |
| 0.4     | 2026-09-19 | Added REQ-SEC-008 (export privacy) and Q-18 from the security design; completed the document set (05–08).                                                                                                                                            |
