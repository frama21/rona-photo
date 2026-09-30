# Architecture decision records

One page each: context, decision, consequences. Numbering follows [SDD §19](../SDD.md). ADRs 0001–0015 were accepted or amended in P0 (WP-0.6) using measurements taken during the P0 audit (its log has since been deleted; see git history); 0016–0019 were added later (P1/P4) as the corresponding work landed; 0020 records the 2026-09 restructure and 0021 its follow-up (one kind per file, module routes and stores). Superseding an ADR needs a new one; do not edit history.

| ADR                                                               | Decision                                                                                            | Status                             |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------- |
| [0001](0001-feature-based-structure-with-app-features-shared.md)  | Feature-based structure with app / features / shared / engine                                       | Superseded by 0020                 |
| [0002](0002-react-free-engine-errors-as-codes-no-user-string.md)  | React-free engine; errors as codes; no user strings                                                 | Accepted                           |
| [0003](0003-one-store-from-four-cross-feature-slices-feature.md)  | One store from four cross-feature slices; feature-local state stays local                           | Accepted (amended by 0020, 0021)   |
| [0004](0004-routing-by-typed-route-table-history-no-router-d.md)  | Routing by typed route table + history; no router dependency                                        | Superseded by 0020                 |
| [0005](0005-in-repo-virtualisation-core.md)                       | In-repo virtualisation core                                                                         | Accepted                           |
| [0006](0006-ui-kit-shadcn-4-21-0-on-base-ui-native-custom-do.md)  | UI kit: shadcn 4.21.0 on Base UI + native + custom domain controls; no Radix                        | Accepted (amended by the P0 spike) |
| [0007](0007-small-typed-i18n-catalogue-intl.md)                   | Small typed i18n catalogue + Intl                                                                   | Accepted                           |
| [0008](0008-additive-schema-evolution-with-a-frozen-v1-3-0-h.md)  | Additive schema evolution with a frozen v1.3.0 hydrate                                              | Accepted (amended)                 |
| [0009](0009-golden-images-on-a-deterministic-software-render.md)  | Golden images on a deterministic software renderer; enforced per backend                            | Accepted (amended by measurement)  |
| [0010](0010-single-font-family-inter-variable-with-tabular-n.md)  | Single font family (Inter Variable) with tabular numerals                                           | Accepted                           |
| [0011](0011-model-manifest-with-sha-256-verification.md)          | Model manifest with SHA-256 verification                                                            | Accepted                           |
| [0012](0012-trusted-types-in-report-only-mode-first.md)           | Trusted Types in report-only mode first                                                             | Accepted                           |
| [0013](0013-forbidden-dependency-guard-radix-tanstack-ratche.md)  | Forbidden-dependency guard (Radix, TanStack) — ratchet                                              | Accepted (implemented in P0)       |
| [0014](0014-react-compiler-only-after-p1-measurement.md)          | React Compiler only after P1 measurement                                                            | Accepted (adopted in P1)           |
| [0015](0015-storybook-narrowed-for-component-docs-and-intera.md)  | Storybook (narrowed) for component docs and interaction checks; screenshot baselines via Playwright | Accepted                           |
| [0016](0016-size-waiver-for-renderers-and-shaders.md)             | Size waiver for renderers and shaders                                                               | Accepted                           |
| [0017](0017-feature-directory-map-and-graph-amendments.md)        | Feature directory map and graph amendments                                                          | Superseded by 0020                 |
| [0018](0018-long-tasks-already-in-workers-measure-dont-move.md)   | Long tasks already in workers: measure, do not move                                                 | Accepted                           |
| [0019](0019-heic-decoding-via-libheif-js.md)                      | HEIC decoding via libheif-js, lazy-loaded                                                           | Accepted                           |
| [0020](0020-app-modules-core-shared-structure.md)                 | app / modules / core / shared structure                                                             | Accepted (amended by 0021)         |
| [0021](0021-one-kind-per-file-module-routes-and-stores.md)        | One kind per file, module routes, module stores                                                     | Accepted                           |
| [0022](0022-raw-process-version-2-linear-pipeline.md)             | RAW Process Version 2: a linear, scene-referred RAW pipeline                                        | Accepted                           |
| [0023](0023-camera-profiles-lumen-color.md)                       | Camera profiles: LUMEN Color, LUMEN Neutral, Linear                                                 | Accepted (amended by 0025)         |
| [0024](0024-pv2-tone-sliders-highlights-open-and-thumbnails.md)   | PV2 tone sliders, highlights, open transition and thumbnails                                        | Accepted                           |
| [0025](0025-per-make-baseline-and-slider-calibration.md)          | Camera-neutral global standard: per-maker baselines, global profile, sliders                        | Accepted                           |
| [0026](0026-tiled-export-pipeline-and-streaming-encoders.md)      | Tiled export pipeline and streaming encoders                                                        | Accepted                           |
| [0027](0027-project-db-source-of-truth-and-write-safety.md)       | The folder database is the source of truth: reconcile, never rebuild; write safely                  | Accepted                           |
| [0028](0028-staged-import-pipeline.md)                            | Staged import: embedded preview first, warm the PV2 source in the background                        | Accepted                           |
| [0029](0029-interactive-at-linear-open-and-neighbour-prefetch.md) | Develop opens from the linear source alone; neighbours read ahead; superseded decodes dropped       | Accepted                           |
| [0030](0030-unified-preview-render-contract.md)                   | One preview render contract: same source, same render body, same signature inputs                   | Accepted                           |
