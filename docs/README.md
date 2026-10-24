# RONA v2 documentation index

> Baseline: RONA v1.3.0 → v2.0.0 (the P0–P4 revamp: new identity/UI kit, feature-based architecture, English + Indonesian, WCAG 2.2 AA). Docs below are the project's live source of truth, promoted from planning artifacts at P4.4 (2026-09-23). Language: English; project communication is Indonesian.

## Document map

| Doc                                                              | Contents                                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [PRD.md](PRD.md)                                                 | Product requirements, personas, assumptions/open questions (`A-*`/`Q-*`), risks |
| [User-Journey-and-Flow.md](User-Journey-and-Flow.md)             | User journeys and flow diagrams                                                 |
| [UIUX-Spec-and-Design-System.md](UIUX-Spec-and-Design-System.md) | Design system, component specs, screen layouts                                  |
| [SRS.md](SRS.md)                                                 | Software requirements specification (testable `SRS-*` statements)               |
| [SDD.md](SDD.md)                                                 | System/technical design: architecture, modules, data, runtime                   |
| [Test-Plan-and-QA.md](Test-Plan-and-QA.md)                       | Test plan, quality gates, traceability, manual audit results                    |
| [Real-Device-Perf-Checklist.md](Real-Device-Perf-Checklist.md)   | Manual procedure and results table for measuring on real devices (F-17)         |
| [Engineering-Principles.md](Engineering-Principles.md)           | Engineering principles — Clean Code, YAGNI, DRY, KISS, a11y                     |
| [Security.md](Security.md)                                       | Security model, threat model, headers/CSP, ASVS/Top-10 mapping, vuln reporting  |
| [adr/](adr/README.md)                                            | Architecture decision records (0001–0030)                                       |

Read order for a newcomer: this file → PRD → User Journey → UI/UX → SRS → SDD → Test Plan → Principles → Security.

## Traceability model

Every requirement keeps one ID for its whole life. Downstream documents **reference** IDs; they never redefine them.

```
PRD (REQ-*)  ──►  User Journey (UJ-*, FL-*)  ──►  UI/UX (component & screen specs)
     │                                                   │
     └──────────►  SRS (SRS-*, each cites REQ-*)  ───────┴──►  SDD (modules, ADRs)  ──►  Test Plan (TC-*, cites SRS-*)
```

| Prefix                                | Meaning                            | Defined in        |
| ------------------------------------- | ---------------------------------- | ----------------- |
| `G-nn`                                | Product goal                       | PRD               |
| `REQ-<AREA>-nnn`                      | Product-level requirement          | PRD               |
| `A-nn` / `Q-nn` / `R-nn`              | Assumption / Open question / Risk  | PRD               |
| `UJ-nn` / `FL-nn`                     | User journey / flow diagram        | User Journey      |
| `D-nn`                                | Locked decision (this file, below) | this file         |
| `SRS-<AREA>-nnn`, `ADR-nnn`, `TC-nnn` | Later documents                    | SRS/SDD/Test Plan |
| `FR-*`, `DEV-*`, `EXP-*` (legacy)     | v1.x spec IDs, kept for baseline   | v1.x docs         |

`REQ` areas: `ARC` architecture · `UIK` UI kit · `DSN` design · `A11Y` accessibility · `PRF` performance · `SEC` security · `DAT` data & compatibility · `TST` testing · `DEV` developer experience · `I18` internationalisation · `PWA` offline/update · `FTR` new features.

Priority uses **MoSCoW** (Must / Should / Could / Won't for this cycle). Traceability coverage (every `SRS-*` cited by a `TC-*`, every PRD `REQ-*` cited in SRS) is checked by `pnpm run check:trace` (`scripts/check-trace.mjs`).

## Locked decisions

Decisions below were made by the product owner and are **inputs**, not proposals.

| ID   | Decision                                                                                                                             | Consequence                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D-01 | **React 19.3.**                                                                                                                      | Stay on React; no Vue rewrite. Trusted Types integration and stable `<ViewTransition>` become available.                                                                                   |
| D-02 | **TypeScript**, strict mode.                                                                                                         | No `any` without a documented waiver.                                                                                                                                                      |
| D-03 | **Tailwind CSS 4**.                                                                                                                  | Token-first CSS (`@theme inline`), no runtime styling library.                                                                                                                             |
| D-04 | **Zustand** for state.                                                                                                               | Keep the slice model; separate persistence from slices.                                                                                                                                    |
| D-05 | **shadcn CLI pinned to 4.21.0**, initialised with the **Base UI** flavour (`--base base`).                                           | Components are copied into the repo and owned by the team. `asChild` is replaced by Base UI's `render` composition.                                                                        |
| D-06 | **No Radix** (`radix-ui`, `@radix-ui/*`, and forks such as Reka UI).                                                                 | CI guard forbids re-introduction (`check:deps`).                                                                                                                                           |
| D-07 | **No TanStack** (Router, Query, Form, Table, Store, **Virtual**).                                                                    | `@tanstack/react-virtual` replaced by an in-repo `virtual-grid` core; routing by typed path URLs on wouter (ADR-0020); Zustand + async services for data; React 19 form Actions for forms. |
| D-08 | **`app / modules / core / shared` structure** (ADR-0020), one kind per file (ADR-0021).                                              | Boundaries lint-enforced (`boundaries`, `check:layout`, `check:separation`, `check:cycles`).                                                                                               |
| D-09 | **WCAG 2.2 Level AA** is the accessibility floor.                                                                                    | New 2.2 criteria (2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7) are explicit requirements.                                                                                                           |
| D-10 | **Incremental (strangler) migration** of the live product.                                                                           | Every phase ships a working app; no big-bang rewrite.                                                                                                                                      |
| D-11 | Toolchain: **pnpm, Vite, Vitest, Playwright, Storybook**.                                                                            | —                                                                                                                                                                                          |
| D-12 | All **documents** are written in English; project communication is in Indonesian.                                                    | —                                                                                                                                                                                          |
| D-13 | The visual identity is **replaced**, not evolved.                                                                                    | New palette, type, shape, motion and mark; token architecture kept; old stored preferences must still load (REQ-DSN-005).                                                                  |
| D-14 | The product UI ships in **English and Indonesian**.                                                                                  | i18n is a Must (REQ-I18-*); locale completeness is a release gate.                                                                                                                         |
| D-15 | **One developer.** No CI service; every gate runs locally via `pnpm run ci`; no canary channel (see PRD A-15).                       | Each component is touched once; cut lines defined.                                                                                                                                         |
| D-16 | No enterprise or regulatory client; ASVS 5.0 L1 (applicable) + L2 for file/input, config, dependency and privacy controls.           | Security effort concentrates on privacy and untrusted-input handling.                                                                                                                      |
| D-17 | Identity **"Calm Light"**: neutral chrome, one accent (Ember by default since ADR-0035; Rona Blue before), balanced dark and light.  | Original assets; see UI/UX spec.                                                                                                                                                           |
| D-18 | **One font family** (Inter Variable) with tabular numerals.                                                                          | Fewer files to cache and render; helps low-end devices.                                                                                                                                    |
| D-19 | **Mark and wordmark**: _SUPERSEDED by ADR-0035_ — frame and ember light (was "lens of light"); lowercase "rona" wordmark (ADR-0036). | Assets in `assets/brand`, drawn by `pnpm brand`.                                                                                                                                           |

## Assets

`docs/assets/`, referenced from [UIUX-Spec-and-Design-System.md](UIUX-Spec-and-Design-System.md) as `assets/`.

| Folder              | Contents                                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assets/brand/`     | Mark (and its small cut), wordmark, horizontal and stacked lockups (light and dark), app icon, maskable icon, favicon (SVG) and `brand-overview.png`, all drawn by `pnpm brand` |
| `assets/brand/png/` | PWA icons (192, 512, maskable), apple-touch icon, favicons (16/32/48), mark and lockup PNGs                                                                                     |
| `assets/mockups/`   | Concept renders (SVG + PNG): Develop and Library (desktop, dark and light), Develop (mobile), neutral palette board                                                             |

## Maintenance rules

1. One owner per document; changes go through pull requests like code.
2. A change to a requirement updates its ID's row in every downstream document in the **same PR**.
3. Add an **ADR** for every decision that changes structure, dependencies, or a locked decision above.
4. Documents describe the _target_; a `Status` column (Baseline / Planned / Done) in the SRS tracks reality.
