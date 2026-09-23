# LUMEN v2 Revamp — Documentation Suite

> **Status:** Draft v0.4 · **Date:** 2026-09-19 · **Baseline:** LUMEN v1.3.0 (commit `89f949a2`, knowledge graph of the same date) · **Language:** English
>
> Purpose: one traceable set of documents to **revamp, redesign and restructure** the production LUMEN code base and add new features, without breaking existing users.

---

## 1. Document map

**As of P4.4 (2026-09-23) these 8 documents live at `docs/*.md` (repo root docs), not here — the
revamp is code-complete, so they were promoted from planning artifacts to the project's live
source of truth (the numbering was dropped from the filename in the move). This file, and
everything else in `docs/revamp/`, stays as the process archive: traceability model, locked
decisions, completeness matrix (§8 below), and the batch-by-batch progress logs.**

| #   | Document                                     | File                                | Status                         | Batch |
| --- | -------------------------------------------- | ----------------------------------- | ------------------------------ | ----- |
| 01  | Product Requirements Document (PRD)          | `../PRD.md`                         | Draft 0.4                      | 1     |
| 02  | User Journey & User Flow                     | `../User-Journey-and-Flow.md`       | Draft 0.3                      | 1     |
| 03  | UI/UX Design Specification & Design System   | `../UIUX-Spec-and-Design-System.md` | Draft 0.1 (design review Q-17) | 2     |
| 04  | Software Requirements Specification (SRS)    | `../SRS.md`                         | Draft 0.3                      | 2     |
| 05  | System / Technical Design Document (SDD/TDD) | `../SDD.md`                         | Draft 0.1                      | 3     |
| 06  | Test Plan & Quality Assurance                | `../Test-Plan-and-QA.md`            | Draft 0.1                      | 3     |
| 07  | Engineering Principles                       | `../Engineering-Principles.md`      | Draft 0.1                      | 4     |
| 08  | Security (OWASP)                             | `../Security.md`                    | Draft 0.4                      | 4     |
| —   | Contributor guide                            | `../../CONTRIBUTING.md`             | Rewritten 2026-09-23           | 4     |
| —   | ADRs 0001–0015 (`../adr/`)                   | `../adr/README.md`                  | Accepted 2026-09-19            | P0    |
| —   | P0 code audit (docs vs. code)                | `audit-p0.md`                       | Done 2026-09-19                | P0    |

Read order for a newcomer: README → PRD → User Journey → UI/UX → SRS → SDD → Test Plan → Principles → Security.

## 2. Traceability model

Every requirement keeps one ID for its whole life. Downstream documents **reference** IDs; they never redefine them.

```
PRD (REQ-*)  ──►  User Journey (UJ-*, FL-*)  ──►  UI/UX (component & screen specs)
     │                                                   │
     └──────────►  SRS (SRS-*, each cites REQ-*)  ───────┴──►  SDD (modules, ADRs)  ──►  Test Plan (TC-*, cites SRS-*)
```

| Prefix                                | Meaning                           | Defined in |
| ------------------------------------- | --------------------------------- | ---------- |
| `G-nn`                                | Product goal                      | PRD        |
| `REQ-<AREA>-nnn`                      | Product-level requirement         | PRD        |
| `A-nn` / `Q-nn` / `R-nn`              | Assumption / Open question / Risk | PRD        |
| `UJ-nn` / `FL-nn`                     | User journey / flow diagram       | 02         |
| `D-nn`                                | Locked decision (this file)       | README     |
| `SRS-<AREA>-nnn`, `ADR-nnn`, `TC-nnn` | Later documents                   | 04/05/06   |
| `FR-*`, `DEV-*`, `EXP-*` (legacy)     | v1.x spec IDs, kept for baseline  | v1.x docs  |

`REQ` areas: `ARC` architecture · `UIK` UI kit · `DSN` design · `A11Y` accessibility · `PRF` performance · `SEC` security · `DAT` data & compatibility · `TST` testing · `DEV` developer experience · `I18` internationalisation · `PWA` offline/update · `FTR` new features.

Priority uses **MoSCoW** (Must / Should / Could / Won't for this cycle).

## 3. Locked decisions

Decisions below were made by the product owner and are **inputs**, not proposals.

| ID   | Decision                                                                                                                                          | Consequence                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| D-01 | **React 19.3** (19.3.0 was published 2026-09-09).                                                                                                 | Stay on React; no Vue rewrite. Trusted Types integration and stable `<ViewTransition>` become available.                  |
| D-02 | **TypeScript**, strict mode.                                                                                                                      | No `any` without a documented waiver.                                                                                     |
| D-03 | **Tailwind CSS 4**.                                                                                                                               | Token-first CSS (`@theme inline`), no runtime styling library.                                                            |
| D-04 | **Zustand** for state.                                                                                                                            | Keep the slice model; separate persistence from slices.                                                                   |
| D-05 | **shadcn CLI pinned to 4.21.0**, initialised with the **Base UI** flavour (`--base base`).                                                        | Components are copied into the repo and owned by the team. `asChild` is replaced by Base UI's `render` composition.       |
| D-06 | **No Radix** (`radix-ui`, `@radix-ui/*`, and forks such as Reka UI).                                                                              | 16 current Radix packages must be removed. CI guard forbids re-introduction.                                              |
| D-07 | **No TanStack** (Router, Query, Form, Table, Store, **Virtual**).                                                                                 | `@tanstack/react-virtual` must be replaced. See replacement table below.                                                  |
| D-08 | **Feature-based structure** with enforced public APIs.                                                                                            | Replaces the 7-layer FSD; import boundaries stay lint-enforced.                                                           |
| D-09 | **WCAG 2.2 Level AA** is the accessibility floor.                                                                                                 | New 2.2 criteria (2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7) are explicit requirements.                                          |
| D-10 | **Incremental (strangler) migration** of the live product.                                                                                        | Every phase ships a working app; no big-bang rewrite.                                                                     |
| D-11 | Toolchain stays: **pnpm, Vite, Vitest, Playwright**.                                                                                              | Storybook is proposed in addition (A-08).                                                                                 |
| D-12 | All **documents** are written in English; project communication is in Indonesian.                                                                 | —                                                                                                                         |
| D-13 | The visual identity is **replaced**, not evolved (owner answer, 2026-09-19).                                                                      | New palette, type, shape, motion and mark; token architecture kept; old stored preferences must still load (REQ-DSN-005). |
| D-14 | The product UI ships in **English and Indonesian**.                                                                                               | i18n is a Must (REQ-I18-*); locale completeness is a release gate.                                                        |
| D-15 | **One developer.** Delivery is organised in release trains R1–R4 (PRD §9.2).                                                                      | CI is the reviewer; each component is touched once; cut lines defined.                                                    |
| D-16 | No enterprise or regulatory client; ASVS 5.0 L1 (applicable) + L2 for file/input, config, dependency and privacy controls.                        | Security effort concentrates on privacy and untrusted-input handling.                                                     |
| D-17 | Identity **"Calm Light"**: neutral chrome, one accent (Lumen Blue), balanced dark and light; reference is Lightroom (cloud) in _principles only_. | Original assets; see doc 03.                                                                                              |
| D-18 | **One font family** (Inter Variable) with tabular numerals; Space Grotesk and JetBrains Mono are removed.                                         | Fewer files to cache and render; helps low-end devices.                                                                   |
| D-19 | New **mark and wordmark** ("lens of light"; stroke-drawn wordmark) designed for LUMEN; name stays LUMEN.                                          | Assets in `assets/brand`; pending owner review (Q-17).                                                                    |

> **Note on D-05.** The exact CLI version `4.21.0` could not be independently confirmed at authoring time. Phase 0 must verify it (`pnpm dlx shadcn@4.21.0 --version`) and record the outcome as an ADR. If it does not exist, pin the nearest published 4.x release and update this file.

### 3.1 Replacements forced by D-06 and D-07

| Removed                                    | Used today for                      | Replacement (proposed, ratified in SDD)                                                                                                                         |
| ------------------------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 16 × `@radix-ui/*`                         | Dialog, Select, Slider, Menus, etc. | shadcn components on **Base UI**, native HTML (`<dialog>`, `<details>`, `<input>`), and custom domain controls. Per-component matrix in the UI/UX spec and SDD. |
| `@tanstack/react-virtual`                  | Grid and filmstrip virtualisation   | Own `virtual-grid` core (pure TypeScript, unit-testable) plus a thin React hook. Evaluate a small maintained library only if the core proves too costly.        |
| TanStack Router (was proposed, never used) | Route by state today                | Typed route table + history integration (~100 lines), lazy routes via `React.lazy`. No router dependency (YAGNI: four screens, no server URLs).                 |
| TanStack Query (was proposed)              | Async local data                    | Zustand `status` slice + plain async services + `AbortController` + React 19 `use()`/Suspense for model and asset loading.                                      |
| TanStack Form (was proposed)               | Export / Preset / Settings dialogs  | React 19 form Actions (`useActionState`) + a schema validator (Zod 4 or Valibot — decided in SDD).                                                              |

## 4. Baseline facts used across the suite

Source: `PRODUCT_KNOWLEDGE.md` (v1.3.0) and `GRAPH_REPORT.md` (commit `89f949a2`). Where these disagree with the running code, **the code wins**; discrepancies found so far:

- Product knowledge lists Settings as a page; the code has only `SettingsDialog` → **dialog** (confirmed in P0).
- Full P0 audit of docs vs. code: [`audit-p0.md`](audit-p0.md) (import-cycle gate not actually enforced today, duplicate counts, demo-seed reachable from Settings, persisted-key inventory).

## 5. Assumptions register

Assumptions (`A-nn`) and open questions (`Q-nn`) live in **PRD §13**. Any answer from the product owner must be applied there first, then propagated.

## 6. Maintenance rules

1. One owner per document; changes go through pull requests like code.
2. A change to a requirement updates its ID's row in every downstream document in the **same PR**.
3. Add an **ADR** for every decision that changes structure, dependencies, or a locked decision.
4. Documents describe the _target_; a `Status` column (Baseline / Planned / Done) in the SRS tracks reality.

## 7. Assets

Moved to `docs/assets/` (P4.4) alongside the promoted spec docs — referenced from
`../UIUX-Spec-and-Design-System.md` as `assets/`.

| Folder                 | Contents                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `../assets/brand/`     | Mark, wordmark, lockups (light and dark), app icon, maskable icon, favicon (SVG) and `brand-overview.png`           |
| `../assets/brand/png/` | PWA icons (192, 512, maskable), apple-touch icon, favicons (16/32/48), mark and lockup PNGs                         |
| `../assets/mockups/`   | Concept renders (SVG + PNG): Develop and Library (desktop, dark and light), Develop (mobile), neutral palette board |

The mockups are generated from the design tokens and are a **design target**, not screenshots of a built UI.

## 8. Completeness matrix — what was requested and where it is

| Requested item                                                                                                                         | File                                              | Notes                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| UI/UX Design Specification & Design System                                                                                             | `../UIUX-Spec-and-Design-System.md`               | New identity "Calm Light", tokens (contrast verified), components, screens, a11y, i18n; assets in `assets/`   |
| Product Requirement Document (PRD)                                                                                                     | `../PRD.md`                                       | Goals, personas, 75 requirements, phases (one developer), risks, assumptions                                  |
| User Journey & User Flow                                                                                                               | `../User-Journey-and-Flow.md`                     | 10 journeys, 10 flows (Mermaid), screen inventory, drag alternatives (WCAG 2.5.7)                             |
| Software Requirement Specification (SRS)                                                                                               | `../SRS.md`                                       | 186 testable requirements with release train and verification method                                          |
| System Design / Technical Design Document (SDD/TDD)                                                                                    | `../SDD.md`                                       | Feature-based structure, migration map, state, engine, data, i18n, PWA, performance, work packages, ADR index |
| Test Plan & Quality Assurance                                                                                                          | `../Test-Plan-and-QA.md`                          | Strategy, gates, 159 test cases mapped to every SRS row, checklists, defect process                           |
| Principles (DRY, YAGNI, KISS, SOLID, Clean Code, Reusable, Semantic, Well documented, Easy to understand / use / hand over, A11y WCAG) | `../Engineering-Principles.md`                    | Each principle has a LUMEN-specific rule and an enforcement mechanism                                         |
| Security (OWASP standard, world-class security)                                                                                        | `../Security.md`                                  | Threat model, ASVS 5.0 and Top 10:2025 mapping, hardening, input limits, privacy, supply chain, IR            |
| Feature-based project structure                                                                                                        | `../SDD.md` §3–§4                                 | Target tree, allowed feature graph, old → new map                                                             |
| WCAG 2.2                                                                                                                               | UI/UX §6, SRS §7, Test Plan §10.3, Principles §12 | New 2.2 criteria are explicit requirements                                                                    |
| React 19.3, Tailwind 4, Zustand, shadcn 4.21.0 (no Radix, no TanStack)                                                                 | README §3, SDD §1.3, §5, §10                      | Locked decisions and their consequences                                                                       |

## 9. Tooling in this package

| File                      | Purpose                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `scripts/check-trace.mjs` | Verifies PRD → SRS → Test Plan traceability (`node scripts/check-trace.mjs --matrix` also writes `traceability-matrix.md`) |
| `traceability-matrix.md`  | Generated SRS → test-case matrix                                                                                           |

Keep these documents in the repository under `docs/` and run the script in CI so requirements and tests cannot drift apart.
