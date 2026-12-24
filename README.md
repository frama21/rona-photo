<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/rona-logo-horizontal-on-dark.svg">
    <img src="docs/assets/brand/rona-logo-horizontal.svg" alt="RONA" width="320">
  </picture>
</h1>

**Professional photo editing. In your browser. Nothing leaves your device.**

A fully client-side photo editor: a RAW-aware catalog, a non-destructive Develop pipeline on WebGL2 (or WebGPU), on-device AI, and an installable, offline-first PWA. No uploads, no cloud, no subscription.

`v2.16.0` · `React 19` · `TypeScript 7` · `Vite 8` · `Tailwind CSS 4` · `Zustand 5` · `WebGL2` · `WebGPU` · `OPFS` · `libraw-wasm` · `libheif-js` · `ONNX Runtime Web`

</div>

---

## Welcome

RONA is a photo editor that runs entirely in the browser, on desktop, tablet and phone. It imports RAW, HEIC, JPEG XL, JPEG 2000, JPEG, PNG, WebP and TIFF photos, lets you rate and organise them, and edits them without ever touching the originals. When you're done it exports finished files, all on your own machine. The AI tools (subject masking, Auto, denoise, super-resolution) are bundled models that run on-device.

### If you're here to…

- **use it:** run it locally ([Getting started](#getting-started)), or install the deployed PWA from the browser's _Install_ / _Add to Home Screen_. It works offline after the first load.
- **understand it:** read [How RONA works](#how-rona-works) and [Architecture](#architecture), then the [docs](#documentation).
- **contribute:** start with [CONTRIBUTING.md](CONTRIBUTING.md). It covers the structure, how to add a feature or UI component, testing, and the real pitfalls.

---

## How RONA works

```text
Welcome ──▶ Project ──▶ Import ──▶ Library ──▶ Develop ──▶ Export
            (folder or   (RAW/HEIC/   (rate, flag,  (non-destructive  (JPEG/PNG/TIFF,
             browser      JPEG/…,      label, key-   edits, masks,     batch, in a
             storage)     thumbnails,  word, search, AI, history)      worker)
                          EXIF, XMP)   collections)
```

1. **Welcome.** Create a project in browser storage (works everywhere; RONA asks the browser to keep it permanently), or bind a real folder with **Open folder** (shown only where the browser supports it: Chrome/Edge desktop). A folder that already holds a RONA project (`.rona-db.json`) is restored as it is, including one moved from another device: your edits, history and presets come back and thumbnails are rebuilt. Recent projects reopen with one tap.
2. **Import.** Drop in photos. RAW files decode on-device through LibRaw (WebAssembly). The camera's embedded preview is used on import, so the first photos show at once and the Library shows each RAW as its camera shot it; the editing source is made when you open the photo: it shows its camera picture at once (edit panel locked), becomes editable on a half-size decode, then switches to the full-quality decode without a colour jump, and the RAW keeps its camera's look. That conversion runs in a background worker, and the result is cached as a lossless Smart Preview so reopening takes about 80 ms. An activity card shows the import's progress, what is happening now and a cancel. HEIC uses the browser's own decoder in Safari and libheif elsewhere. EXIF, thumbnails and duplicate hashes are computed, and existing camera-raw `.xmp` / `.rona.json` sidecars are read back. In a folder project, a photo added from outside the folder is copied into it, without writing over anything there. A second import waits for the first.
3. **Library.** Browse a virtualised grid. Rate, flag and colour-label photos, add hierarchical keywords, build collections and Smart Collections, search, and compare.
4. **Develop.** Every edit is a set of numbers, never baked-in pixels. The GPU pipeline re-renders the original on every change (a half-size draft while a control is being dragged, full size on release, so sliders stay smooth), and each change is a labelled undo step.
5. **Export.** A batch queue renders and encodes in a Web Worker with sizing, sharpening, colour space, watermark and metadata options.

Projects save automatically with atomic writes and backup recovery, and every finished edit is noted at once, so it survives a tab that dies before the save. Nothing, not photos, edits or telemetry, is sent over the network.

**On desktop**, Develop has the Navigator and the Info · History · Sets · Snapshots tabs (Info first) on the left, and on the right the histogram, a centred tool row (Edit · Crop & Straighten · Masking · Presets) and the edit sections, in the same order as the phone: Light · Color · Effects · Detail · Optics · Healing · Profile. Geometry sits inside Crop and LUTs inside Presets.

**On phones and tablets** (below 1024 px, or any touch-first device) Develop is full-screen:

- The photo fills the screen under a transparent top bar.
- A frosted glass stack floats at the bottom: the tool panel, the tool row (Light · Color · Effects · Detail · Optics · Healing · Profile) and the bottom bar (Edit · Masks · Presets · Crop).
- Opening a panel slides the photo up so it stays in view.
- The installed iOS/Android app respects the status-bar and home-indicator safe areas.

---

## Features

### Library

- Project-based catalog: bind a real folder (File System Access API), or import into browser storage (OPFS with IndexedDB fallback, works everywhere).
- **RAW in the browser**: CR2/CR3, NEF/NRW, ARW, RAF, ORF, RW2, DNG (including iPhone DNG and JPEG XL data), X3F, GPR, PEF and more, decoded by LibRaw compiled to WebAssembly. When a device can't read a RAW's data, RONA uses the camera's embedded JPEG preview and says so.
- **HEIC/HEIF** in every browser: native in Safari, lazy-loaded libheif (WASM) elsewhere. **JPEG XL and JPEG 2000** in every browser, through RONA's own WASM decoders. Also JPEG, PNG, WebP, AVIF, GIF, BMP and TIFF. Files with more than 8 bits are edited in half floats.
- Import with EXIF extraction, multi-size thumbnails, perceptual-hash duplicate detection, and **XMP read-back** (one "Imported from XMP" undo step).
- Virtualised grid and filmstrip, **stress-tested with a 10,000-image catalog** (opens in ~0.3 s, sharded auto-save).
- Star ratings, colour labels, pick/reject flags; collections and rule-based Smart Collections (`ISO ≥ 3200`, `Rating ≥ 4`, …).
- **Hierarchical keywords** (`Trip/Bali/Ubud`) with a keyword tree and auto-suggest; full-text search.
- Compare: side-by-side survey or **overlay** (opacity blend / split-reveal).
- Mobile: sort by date or name, Select mode, long-press multi-select with Remove / Copy Edit / Paste Edit.

### Develop (100% non-destructive)

- **Profile** (RAW): RONA Color, RONA Neutral or Linear with an Amount slider, previewed on the photo (a filmstrip on phones, a hover preview on desktop).
- **Light**: Exposure · Contrast · Highlights · Shadows · Whites · Blacks, with a live RGB histogram and clipping indicators. **Auto** blends an instant histogram estimate with an on-device CNN in one undo step. **Tone curve**: point curves for RGB, Red, Green and Blue plus a parametric curve, read from and written to `.xmp` sidecars.
- **Color**: Temp/Tint, Vibrance (skin-tone protected), Saturation, Auto WB, B&W. **Color Mix** (HSL for 8 ranges) and **Color Grading** (shadows/midtones/highlights wheels, Blending, Balance, plus a **Global** wheel that tints the whole image).
- **Effects & Detail**: Clarity, Dehaze, Vignette, Film Grain, Sharpening, Noise Reduction (luminance + colour).
- **Geometry & Optics**: crop with aspect presets and six composition guides, free and 90° rotate, flip, keystone, distortion, CA and vignetting correction, **Auto and Guided Upright**.
- **Local adjustments**: Brush / Linear / Radial (rotatable) masks with their own Light, Color and Effects settings, combined with **Add / Subtract / Intersect**.
- **AI, fully on-device**: Select Subject and Select Background (PicoDet-S + U²-Net, fully automatic), and **AI Enhancement** (denoise or 2×/4× super-resolution for RAW, saved as a best-effort `.dng`).
- Healing, Clone and Red Eye; full labelled history with undo/redo (up to 200 steps per photo), snapshots.
- **Presets**: built-in pack, partial presets, JSON import/export, **`.lrtemplate`/`.xmp` preset import**, a thumbnail gallery on mobile, **LUTs** (`.cube`/`.3dl`) next to the presets, Sync / Auto-Sync / Match Total Exposures across photos. After a sync every target thumbnail updates at once with a status badge, and one Undo (toast or Ctrl/Cmd+Z in Library) puts them all back.
- **XMP sidecars**: writes camera-raw (`crs:`) `.xmp` (plus `.rona.json`) next to originals in folder-bound projects.

### Export

- **A dialog that explains itself**: labelled sections (File, Size, Output sharpening, Metadata, Watermark, Save to, File name) with a one-line hint each, a Preset dropdown in the header, and a sticky footer with a live summary.
- JPEG / PNG / TIFF in sRGB, Adobe RGB or Display P3 (ICC embedded), EXIF for every format. Copyright is always written; **Camera info** and **Location (GPS)** are two independent switches, and GPS is off by default.
- **8- or 16-bit** PNG/TIFF straight from the float pipeline, output sharpening (default None), resize modes, filename templates with tap-to-insert tokens. Each file keeps its source PPI (240 when the file has none).
- **Watermark editor**: text or logo, opacity and size, with a live preview on your photo and nine dots to place it.
- Batch queue **rendered and encoded in a Web Worker**, tile by tile at full resolution with streaming JPEG/TIFF/PNG encoders, so memory doesn't grow with the photo (ADR-0026); progress, ETA and cancel; export presets; quick export (⌘⇧E). On phones and tablets finished photos go out one by one through **Share / Save**, and an interrupted batch can be resumed. A second export waits for the first, and an export never replaces an original (the new file gets a number).

### Platform

- **Installable PWA**, offline after the first load, with an _Update now_ notice that never reloads mid-edit. On desktop, the top bar doubles as the window's title bar (Window Controls Overlay).
- **English and Indonesian**, switchable at any time.
- **WCAG 2.2 AA**: keyboard alternatives for every drag tool, visible focus, skip link, screen-reader semantics. Light/Dark theme with three accent colours (Teal, Ember and Blue; Ember, the brand colour, by default).
- Keyboard shortcuts (G, D, F, L, 1–5 rate (Shift+1–5 too), Shift+0 clear, 6–9 label (Shift+6–9 too), 0 purple in Library, P/X flag, U unflag, `\`, R, Q, K, M…); touch gestures (pinch zoom, swipe, edge-swipe drawer, long-press rating, hold to see the original).
- **Security**:
  - a strict CSP ships with the app
  - cross-origin isolation and hardening headers are sent in production
  - a Trusted Types default policy runs in report-only mode
  - every untrusted-input parser is size- and depth-capped
  - bundled AI models are verified by SHA-256 before use

  See [docs/Security.md](docs/Security.md).

- **Copy diagnostics**: an allow-listed, reviewed-before-copy text bundle for bug reports. Nothing is collected automatically.

---

## Getting started

### Prerequisites

- **Node.js ≥ 22.23.4** and **bun ≥ 1.5.0** (the exact version is pinned in `package.json`)
- **Chrome/Edge 120+** is recommended for development (folder binding). Firefox and Safari use browser-storage projects.

### Run

```bash
bun install
bun run dev           # http://localhost:5173 + LAN URL printed as "Network"
```

**First edit to export in 60 seconds:** **New project** → drop photos into the import dialog → double-click a photo → drag _Exposure_ → `⌘⇧E`.

### Scripts

| Script                                     | Description                                                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`                              | Vite dev server (COOP/COEP headers pre-configured for WASM)                                                                                                                                         |
| `bun run build`                            | Type-check + production build + PWA assets + the MCP server package (`dist/mcp`)                                                                                                                    |
| `bun run preview`                          | Serve the production build locally (this is where the CSP is validated)                                                                                                                             |
| `bun run test`                             | `bun test --parallel`, every `*.test.ts(x)` (unit and integration)                                                                                                                                  |
| `bun run test:unit` / `test:integration`   | `bun test` on `tests/unit-test/` (and `src/test`) only / on `tests/integration-test/` only                                                                                                          |
| `bun run test:all`                         | `test` + `test:e2e` + `test:flows`                                                                                                                                                                  |
| `bun run test:e2e`                         | Playwright E2E (needs `npx playwright install chromium` once)                                                                                                                                       |
| `bun run lint` / `lint:fix`                | oxlint (`.oxlintrc.json`) incl. the layer and module boundary rules as custom rules in `oxlint/` (ADR-0020); `bun run test:lint` tests them                                                         |
| `bun run typecheck`                        | `bun check --no-script -b`: the app, `src/core` on its own (no JSX, Vite or React types), the Node configs and the MCP server                                                                       |
| `bun run format`                           | `bun fmt` (`[fmt]` in `bunfig.toml`)                                                                                                                                                                |
| `bun run check`                            | All guard scripts: forbidden deps, import cycles, source layout, one kind per file, tokens, i18n, models, contrast, file size, traceability, guard and lint-rule self-tests                         |
| `bun run ci`                               | `lint && typecheck && test:coverage && check:coverage && check && build && check:dist && check:size` (`bun ci` alone is bun's frozen install, so keep `run`): the whole local quality gate          |
| `bun run check:size`                       | Per-chunk gzip budgets (`scripts/size-budget.json`) and the initial-JS budget                                                                                                                       |
| `bun run test:headless`                    | The engine in a page without React or the app (`e2e/headless/`)                                                                                                                                     |
| `bun run test:flows`                       | User-journey flows on the dev server, plus the phone export flow on a WebKit iPhone profile                                                                                                         |
| `bun run test:golden` / `test:perf`        | Golden-image render tests / production performance baseline                                                                                                                                         |
| `bun run test:visual` / `test:pwa`         | Screenshot baselines (3 widths × 2 themes × 2 languages) / offline journey on the production build; component docs are the suite design system's Storybook (`design-system/` at the workspace root) |
| `bun run test:xbrowser`                    | Firefox and WebKit end-to-end runs                                                                                                                                                                  |
| `bun run brand` / `bun run icons`          | Draw the logo, icons and `brand-overview.png` into `docs/assets/brand` (Playwright Chromium; ADR-0035) / copy the icons and favicon into `public/`                                                  |
| `bun run models:manifest` / `check:models` | Recompute size/SHA-256/version for the bundled ONNX models / verify the manifest matches (see `src/core/ai/models/README.md`)                                                                       |
| `bun audit` / `bun run sbom`               | Dependency vulnerability check (kept clean via `overrides` in `package.json`) / generate a CycloneDX SBOM to `sbom.json`                                                                            |
| `bun run verify:deploy <url>`              | Post-deploy check: production headers, cross-origin isolation, AI model hashes against a live URL                                                                                                   |
| `bun run sonar`                            | Run `test:coverage`, start SonarQube (Docker) and scan; kept at 0 issues (setup: `bun run sonar:setup`, [`sonarqube/README.md`](sonarqube/README.md))                                               |
| `bun run check:adr [baseRef]`              | Reviewer aid: flags a structural-path change with no `docs/`/README touch in the same diff against `baseRef` (default `main`); not a CI gate, see `CONTRIBUTING.md`                                 |

Commits run format, lint and typecheck through a `lefthook` pre-commit hook.

---

## Architecture

Four top-level folders under `src/` plus `src/test/`, with import rules enforced by oxlint (`rona/element-types`, `rona/entry-point`, `rona/no-deep-import`, `rona/no-export-all`, `rona/core-door`) (ADR-0020, ADR-0053, ADR-0058). Every unit (a feature, a component folder, a core or shared area) is split into kind folders (`constants/ types/ helpers/ hooks/ services/ stores/ components/ pages/ locales/ tests/`), one kind per file and composition-only pages (ADR-0021). Each kind folder and each component folder has an `index.ts` with explicit named exports (no `export *`); code outside a unit imports the nearest barrel, never a file inside it. The engine in `src/core` is headless (no React, no app code, no translations) and is reached through five doors, `core/{edit,render,export,project,ai}/index.ts` (the data model, codecs, color, storage and types have none). Its stores are `zustand/vanilla`, and `shared/helpers/bind-store.helpers.ts` is the one place a store meets React (ADR-0058).

```text
src/
├── app/        # bootstrap, providers (theme, error boundary, per-route error boundary), router (wouter path
│               # URLs, collects each feature's routes.ts, restore on refresh), AppShell, modal host, app-wide
│               # stores (+ persistence), config, i18n (merges every locales/ part), styles
├── features/   # one folder per feature: welcome, library, develop (routes); settings, import, export,
│               # diagnostics, shortcuts-help, enhance, preset-sync, suite-workflow (modals); each owns its
│               # screen state, its locales/ and its tests, and can be deleted without editing the app
├── core/       # headless engine: edit, render (WebGL2/WebGPU/CPU), export, project (open, save, import,
│               # shared catalog), ai (ONNX + bundled models), plus entities (data model and trust-boundary
│               # guards), codecs (RAW/HEIC/TIFF/JXL/JP2, encoders, EXIF), color, storage (OPFS/IDB/File System
│               # Access), workers
├── shared/     # components (UI kit on Base UI + complex shared components), services (catalog, processing,
│               # enhance), events (typed bus), constants, types, helpers, hooks, i18n runtime
└── test/       # bun test setup (preload, DOM, mock helpers), factories, compat oracle, fixtures, fuzz

training/       # standalone PyTorch project that trains the Auto-Enhance CNN
                # (outside the Vite build; only the exported .onnx ships)
e2e/            # cross-cutting Playwright suites: flows, headless, pwa, golden, perf, soak, visual, xbrowser,
                # deploy (a feature's own specs live in src/features/<x>/tests/e2e-test/)
design-system/  # read-only copy of the creative-suite design-system guide (spec, tokens, component guides,
                # logos, catalogue contract); synced from the workspace root, never edited here (ADR-0037)
```

**Render pipeline**: runs per frame on WebGL2 or WebGPU behind one `Renderer` interface, with a CPU fallback.

```text
source ─▶ GEOMETRY (crop·rotate·keystone·distortion·CA)
       ─▶ ADJUST   (WB·exposure·tone·curve·HSL·grading·dehaze·B&W·LUT)
       ─▶ MASK×N   (per-mask local adjustments, brush/linear/radial/AI,
                    compound Add/Subtract/Intersect groups)
       ─▶ BLUR     (half-res gaussian for clarity/NR)
       ─▶ FINISH   (clarity·sharpen·NR·vignette·grain) ─▶ canvas / export
```

**Decoding.** Import goes through `core/codecs/decode/`:

- native `createImageBitmap` first
- UTIF for TIFF, with the chain validated first
- LibRaw in its own worker for RAW, with timeouts and the embedded-preview fallback
- libheif for HEIC outside Safari
- RONA's own decoders in `codec.worker`: JPEG XL (jxl-rs), JPEG 2000 (hayro-jpeg2000) and, for DNG and GPR files LibRaw
  can't unpack, JPEG XL or VC-5 data rewritten as an uncompressed DNG in memory

The large WASM decoders load only when a file needs them.

**Storage model.** Originals stay in _your_ folder (folder mode) or in OPFS (browser-storage mode). Edits live in a per-project JSON database: `.rona-db.json` in folder mode, OPFS otherwise. Writes are debounced and atomic with `.bak` recovery, and optional `.rona.json` / `.xmp` sidecars sit next to your files. Finished edits are also journaled in IndexedDB until a verified save holds them. The schema only ever grows additively, so a database written by an earlier version still opens (data saved under the old LUMEN name is not read, ADR-0034).

**Routes and modals.** Each page feature exports `routes` from `routes.ts`; the router collects `/src/features/*/routes.ts` by glob and checks that no path is used twice (`assertUniquePaths`). Each modal feature exports `modal` from its `index.ts`; the modal host collects `/src/features/*/index.ts` the same way and registers the ids, so menus hide the items of a removed feature. Every route renders inside its own error boundary (`RouteErrorBoundary`): a crash shows an in-place "Try again" screen, or "Reload" after a failed chunk load, and the app shell stays usable. `scripts/check-feature-removal.ts` proves a feature folder can be deleted.

**i18n.** Messages live in `<unit>/locales/{en,id}.ts` parts, placed at the deepest unit that uses the keys (42 parts). `src/app/i18n/catalogues/{en,id}.ts` merge every part with `import.meta.glob` into one lazy chunk per locale (a duplicate key throws in dev and tests); `src/app/config/i18n.config.ts` holds the locales and the fallback. Only `src/app/i18n` may import a `locales/` folder.

**Tests.** A unit's tests sit beside it: `<unit>/tests/unit-test/<kind>/` (`bun test`, mirroring the kind folders), `<unit>/tests/integration-test/` (`bun test`, several units together) and `src/features/<x>/tests/e2e-test/` (that feature's Playwright specs). `bun run test:unit`, `bun run test:integration` and `bun run test:all` run them; cross-cutting Playwright specs stay in `e2e/`, shared setup and fixtures in `src/test/`.

Architecture decisions are recorded as ADRs (ADR-0001 to ADR-0058) in the project's decision log, which is kept outside this repository.

---

## Using with an AI agent (MCP)

RONA ships a local MCP server (`mcp/server.ts`) so any AI agent that supports MCP (Claude Code, Claude Desktop, Cursor,
Windsurf, Gemini CLI, VS Code, Codex CLI and others) can cull, mark, edit and export in the tab you have open. It is off
until you turn it on, it talks to your browser over `127.0.0.1` only, and nothing leaves your computer (ADR-0047).
Desktop only.

1. **Add the server to your agent.** The easiest way: open **Settings > MCP** and copy the config (copy button). It runs
   `npx -y <your RONA address>/mcp`, needs Node 24 and no clone of this repo: `bun run build` packs the server as the file
   `dist/mcp`, and its launcher downloads it again on every start, so it stays current. `bun run dev` serves the same
   package at `/mcp` (for example `npx -y http://localhost:5173/mcp`). `RONA_MCP_PORT` is added when you change the
   port. Most agents read this `mcpServers` format:

   ```json
   { "mcpServers": { "rona": { "command": "npx", "args": ["-y", "http://localhost:5173/mcp"] } } }
   ```

   From a clone (after `bun install`) the entry can also be `{ "command": "node", "args": ["rona-photo/mcp/server.ts"] }`.
   Where the config goes depends on the agent; Settings > MCP groups the same agents by config format in an accordion,
   each section with its own copyable config:

   <details>
   <summary><b>Claude Code, Claude Desktop, Cursor, Windsurf, Gemini CLI</b> · <code>mcpServers</code></summary>

   These agents read the `mcpServers` config above as is; only the place differs:

   - **Claude Code**: save it as `.mcp.json` in the folder where you start Claude Code, then run `/mcp` to check that
     `rona` is connected.
   - **Claude Desktop**: open Settings > Developer > Edit Config, add the `rona` entry under `mcpServers`, then restart
     Claude Desktop.
   - **Cursor**: add it to `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project), then turn `rona` on
     in Cursor's MCP settings.
   - **Windsurf**: add it to `~/.codeium/windsurf/mcp_config.json`, then refresh the MCP servers in Cascade.
   - **Gemini CLI**: add the `mcpServers` part to `~/.gemini/settings.json` (or `.gemini/settings.json` in a project),
     then run `/mcp` to check.

   </details>

   <details>
   <summary><b>VS Code</b> · <code>.vscode/mcp.json</code></summary>

   VS Code uses `servers` with a `type`. Save this as `.vscode/mcp.json` in your workspace, start the server from that
   file, then use agent mode in Chat:

   ```json
   { "servers": { "rona": { "type": "stdio", "command": "npx", "args": ["-y", "http://localhost:5173/mcp"] } } }
   ```

   </details>

   <details>
   <summary><b>Codex CLI</b> · <code>~/.codex/config.toml</code></summary>

   Codex uses TOML. Add this to `~/.codex/config.toml`, then run `/mcp` in Codex to check that `rona` is listed:

   ```toml
   [mcp_servers.rona]
   command = "npx"
   args = ["-y", "http://localhost:5173/mcp"]
   ```

   </details>

   Replace `http://localhost:5173` with your RONA address; with another port add `"env": { "RONA_MCP_PORT": "<port>" }`
   (TOML: `env = { RONA_MCP_PORT = "<port>" }`).

2. Open RONA, open a folder project, then **Settings > MCP > Allow AI agents to control RONA**. The status reads
   _Connected_ once your agent has started the server.
3. Ask, for example: _"Apply the Warm Sunset preset to every photo rated 4 or more and export them as JPEG next to the
   originals."_ The prompt **Cull and export picks** does the whole round.

| Tool                                              | What it does                                                                                                                                              | Asks you first               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `get_status`, `list_photos`, `get_photo`          | Project, photos with marks, short EXIF and whether they have edits                                                                                        |                              |
| `set_marks`                                       | Rating, color label, flag, keywords. Without a tab, give `project_path` and it writes the shared catalog on disk instead                                  |                              |
| `list_presets`, `apply_preset`, `set_adjustments` | Edits go through the app's own actions: the screen changes, history gets a step, values are clamped                                                       |                              |
| `undo`                                            | Takes back the last change the AI agent made                                                                                                              |                              |
| `reset_edits`                                     | Back to the untouched look                                                                                                                                | yes                          |
| `export_photos`                                   | JPEG/PNG/TIFF, quality, long edge; `<name>-edit` next to each original, or a folder inside the project; recorded in the catalog with a link to its source | when it would replace a file |

Every tool that changes something takes `dry_run` to preview. Calls are logged to `.rona-mcp-log.jsonl` in the project
folder (last 1,000 lines). An agent that cannot show the confirmation (for example a non-interactive run such as `claude -p`) gets `DENIED` for the
destructive actions. Exports need the tab open with a folder project; a browser-storage project cannot export next to the
originals.

- **Port.** `RONA_MCP_PORT` (default 41173) on the server and the same number in Settings. The production CSP only allows
  `ws://127.0.0.1:41173` and `ws://localhost:41173`, so another port works on the dev server only. `RONA_MCP_ORIGINS`
  (comma separated) adds tab origins for testing; the defaults are the production site and ports 5173.
- **One tab.** A second tab sees _Another tab is connected_.
- **If the folder changes under RONA** (the server wrote marks, another app, a text editor): when you come back to the
  window RONA reloads the project in place with a toast, or, if you have unsaved changes, asks you to _Reload_ or _Keep mine_.
- Chrome may ask once for "Local Network Access" when the production site first connects to localhost.

---

## Suite workflow

RONA is one of three apps (NATA sorts, RONA edits, KALA cuts video) that open the same project folder; ratings, labels,
flags, keywords and collections travel with it in the shared catalog `.creative-suite.json`. **Settings > About > Suite workflow**
(English and Indonesian) opens a dialog with the four steps (NATA Sort, RONA Edit, KALA Video, AI agent optional)
and marks the app you are in. It has no links out and loads only when opened. The dialog follows the design system
README, "Alur kerja suite".

## Browser support

| Browser                      | Folder binding        | Editing          | HEIC       | PWA                   |
| ---------------------------- | --------------------- | ---------------- | ---------- | --------------------- |
| Chrome / Edge 120+           | ✅ File System Access | ✅ WebGPU/WebGL2 | ✅ libheif | ✅                    |
| Firefox 121+                 | 🟡 browser storage    | ✅ WebGL2        | ✅ libheif | 🟡 no install UI      |
| Safari 17+ (macOS/iOS)       | 🟡 browser storage    | ✅ WebGL2        | ✅ native  | ✅ Add to Home Screen |
| Chrome Android 120+ / iPadOS | 🟡 browser storage    | ✅ WebGL2        | ✅         | ✅                    |

**WebKit and iOS (checked 2026-11-29 with Playwright WebKit, desktop Safari and iPhone 14 profiles).** Safari has no folder
picker, so a project is always an OPFS project (the originals live in the app's own storage) and the shared catalog
`.creative-suite.json` is not shared with NATA or KALA on iOS; exports go to Share or a download. Playwright's WebKit runs
in a private context where IndexedDB refuses Blobs and OPFS is missing, so the phone export flow (`mobile-webkit`) skips
there and only runs on a real device or a persistent WebKit profile; the `webkit` smoke (Welcome, Help, Settings,
language switch, Suite workflow) passes. The MCP bridge for AI agents is desktop Chrome/Edge only.

Without WebGPU or WebGL2, the app falls back to a CPU preview of the core adjustments. Where LibRaw can't run (for example, no shared WebAssembly memory), RAW files open from their embedded preview.

---

## Deployment

Static hosting is enough (Firebase/Vercel/Netlify/Pages/nginx). Serve `dist/` with an SPA fallback **and** cross-origin isolation headers. The WASM/RAW path needs them, and dev already uses them:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

**Firebase Hosting is pre-configured.** [`firebase.json`](firebase.json) sends the full production header set on every response, so `firebase deploy` is turnkey:

- COOP, COEP and CORP (cross-origin isolation)
- `X-Frame-Options: DENY` (clickjacking)
- `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS

It also sends `Content-Security-Policy-Report-Only` (the Trusted Types trial), but on the HTML document only (`/`, `/index.html`), never on worker scripts. `bun run verify:deploy <url>` confirms it all against the live site.

Deploying elsewhere? Mirror `securityHeaders` and `documentHeaders` from `src/app/config/security-headers.config.ts`, and keep the CSP document-scoped as described below. The full rationale is in [docs/Security.md](docs/Security.md).

### Docker

[`Dockerfile`](Dockerfile) installs, builds and runs the tooling with bun alone (`oven/bun`, no Node) and serves `dist/` on
`nginxinc/nginx-unprivileged`, as a non-root user, with the same headers as `firebase.json` (the nginx config is inline
in the Dockerfile, no extra config file). [`docker-compose.yml`](docker-compose.yml) wraps it:

| Command                                                     | What it does                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `docker compose up -d --build`                              | Production build on nginx, http://localhost:8080 (`APP_PORT` to change)                                                               |
| `docker compose --profile development up app-dev`           | Vite dev server with hot reload, http://localhost:5173 (`DEV_PORT`)                                                                   |
| `docker compose --profile development run --rm tools`       | Any project command in the Linux dev image (lint, tests, guards, build)                                                               |
| `docker compose --profile development run --rm wasm-jpeg`   | Rebuild the libjpeg-turbo WASM (emsdk 3.1.74) into `vendor/`                                                                          |
| `docker compose --profile development run --rm wasm-libraw` | Rebuild RONA's LibRaw WASM (emsdk 5.0.7) into `vendor/`                                                                               |
| `docker compose --profile development run --rm wasm-jxl`    | Rebuild the JPEG XL decoder (Rust) into `vendor/`                                                                                     |
| `docker compose --profile development run --rm wasm-jp2`    | Rebuild the JPEG 2000 decoder (Rust) into `vendor/`                                                                                   |
| `docker compose --profile development run --rm wasm-vc5`    | Rebuild the GoPro VC-5 decoder (emsdk 5.0.7) into `vendor/`                                                                           |
| `docker compose --profile development up -d sonarqube`      | SonarQube on http://localhost:9000                                                                                                    |
| `bun run sonar`                                             | Runs `bun run test:coverage`, starts SonarQube, then the scanner (token from `bun run sonar:setup`); results on http://localhost:9000 |

- **Memory.** `bun run build` peaks at about 1.5 GB resident: give Docker at least 3 GB for builds.
- **Commit shown in Copy diagnostics** is filled in automatically: Compose passes `.git` as a separate build context
  that is mounted only while `bun run build` runs (it never enters the image). A plain `docker build` without it reports
  `unknown`; `APP_COMMIT` overrides it (e.g. CI without a checkout).
- **Testing on a phone.** `http://<LAN IP>` is not a secure context: the browser disables OPFS, SharedArrayBuffer
  (LibRaw), Web Share and the wake lock. Use HTTPS, or `adb reverse tcp:5173 tcp:5173` and open `http://localhost:5173`
  on the device.
- Playwright suites (golden, flows, e2e) still run on the host: they need real browsers with GPU/SwiftShader flags.

### Do not add a site-wide Content-Security-Policy header

The CSP is injected into `dist/index.html` at build time as a `<meta http-equiv>` tag, so it applies wherever you host it and you don't need to configure one. It is deliberately absent in `bun run dev`, where it would block React Refresh's inline preamble. `bun run preview` is where you validate the CSP.

If you add a CSP header anyway, scope it to HTML documents only. A blanket `/*` header **silently breaks RAW decoding**:

- A dedicated worker fetched over HTTP takes its CSP from its own response headers, not the page's.
- libraw's Emscripten glue needs `new Function`, which `script-src 'self' 'wasm-unsafe-eval'` forbids.
- Every RAW file then imports as "Format not supported", with nothing in the console.

Don't "fix" that with `'unsafe-eval'`: it weakens the whole app for one dependency's glue code, which doesn't need the page's policy at all. A production host should also send `X-Frame-Options: DENY`, because the clickjacking directive `frame-ancestors` is header-only and cannot travel in the `<meta>` tag.

---

## Documentation

| Doc                                                                        | Contents                                                                                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                         | Contributor guide: structure, adding a feature/component/store slice, testing, gotchas                |
| [docs/README.md](docs/README.md)                                           | Documentation index: document map, traceability model, locked decisions                               |
| [docs/PRD.md](docs/PRD.md)                                                 | Product requirements, personas, roadmap                                                               |
| [docs/User-Journey-and-Flow.md](docs/User-Journey-and-Flow.md)             | User journeys and flow diagrams                                                                       |
| [docs/UIUX-Spec-and-Design-System.md](docs/UIUX-Spec-and-Design-System.md) | Design system, component specs, screen layouts (desktop and mobile)                                   |
| [docs/SRS.md](docs/SRS.md)                                                 | Software requirements specification (testable `SRS-*` statements)                                     |
| [docs/SDD.md](docs/SDD.md)                                                 | System/technical design: architecture, modules, data, runtime                                         |
| [docs/Test-Plan-and-QA.md](docs/Test-Plan-and-QA.md)                       | Test plan, quality gates, traceability                                                                |
| [docs/Engineering-Principles.md](docs/Engineering-Principles.md)           | Engineering principles: Clean Code, YAGNI, DRY, KISS, a11y                                            |
| [docs/Real-Device-Perf-Checklist.md](docs/Real-Device-Perf-Checklist.md)   | Checklist for measuring performance on real devices (the `perf/*.json` numbers come from SwiftShader) |
| [docs/Security.md](docs/Security.md)                                       | Security model, threat model, headers/CSP/Trusted Types, ASVS/Top-10 mapping                          |
| [docs/i18n-review-id.md](docs/i18n-review-id.md)                           | Indonesian translation review and glossary                                                            |
| [training/auto-enhance-cnn/](training/auto-enhance-cnn/README.md)          | Auto-Enhance CNN: architecture, training framework, evaluation report                                 |
| [src/core/ai/models/README.md](src/core/ai/models/README.md)               | Bundled ONNX models, licences/attribution, model-update procedure                                     |
| [CHANGELOG.md](CHANGELOG.md)                                               | Release notes (Keep a Changelog / SemVer)                                                             |

## Status

**v2.16.0.** Everything above is live, including:

- RAW (LibRaw) and HEIC (libheif) decoding
- AI Subject/Background masking, Auto Upright, XMP interop, AI Denoise and Super-Resolution
- the AI-assisted Light ▸ Auto

The on-device models (`picodet-s`, `u2netp`, `superres-x4`, `denoise`, `auto-enhance-cnn`) are bundled in `src/core/ai/models/`, and each is SHA-256 verified before use.

The v2.0.0 revamp brought the new UI kit, English and Indonesian, WCAG 2.2 AA, and the security hardening. v2.1.x brought the full-screen mobile and tablet experience, plus iPhone HEIC and DNG support. v2.2.0 refined the phone layout. v2.3.0 brings camera-accurate RAW rendering (Process Version 2 with camera profiles), real page addresses (a refresh keeps your place), undoable batch sync with live thumbnail updates, and the `app / modules / core / shared` codebase. v2.4.0 gives the desktop sidebar the phone's order, adds the Profile tool, and makes touch sliders smooth. v2.5.0 makes export tiled and streaming on every device (no more crashes on phones), adds Share / Save on phones, redesigns the export dialog, and adds a Docker setup and SonarQube scan. v2.6.0 fixes folder exports, replaces the browser's confirm boxes with in-app dialogs, adds tooltips to every icon button and an Import button next to Export. v2.7.0 makes Open folder restore a project moved between devices instead of overwriting it, imports RAWs several times faster with an activity card that shows every step, opens RAWs and pages through photos in Develop much faster, and renders every preview from the same source as Develop. v2.8.0 is a feedback, motion and mobile pass: failures and slow loads are visible, Library to Develop and the Develop tabs and tools move smoothly, focus rings are never clipped, Undo for Remove from catalog and Retry for failed exports, dropping photos on Welcome, a Changelog in Settings, and a denser phone Develop with a histogram on the photo. v2.9.0 gives each RAW the look of its camera's own JPEG (fitted per photo, kept through resets, presets, sync, undo and Before / After), opens a RAW at once on its camera preview, decodes a RAW only when it is opened and keeps at most 20 decoded RAWs per project, and lets geometry zoom in just enough to leave no black corners. v2.10.0 renames the product to RONA (data saved under the old name is not read), with a new logo and Ember as the default accent. See [CHANGELOG.md](CHANGELOG.md).

## Privacy

RONA makes **zero network requests with your image data**. Decoding, editing, AI (bundled models, run on-device) and export all run in your browser. An end-to-end test records every request across a full import → edit → AI → export journey to prove it. Close the tab and nothing has left your machine. The one exception is opt-in: if you turn on Settings > MCP, the tab opens a WebSocket to `127.0.0.1` (your own computer) to talk to the MCP server you started.

## License

Copyright 2026 Fajar Ramdani A. Licensed under the [Apache License, Version 2.0](LICENSE); third-party notices are in [NOTICE](NOTICE). Bundled third-party components keep their own licences: LibRaw 0.22.1 (LGPL-2.1/CDDL; built with libraw-wasm (ISC) and RONA's streaming wrapper by `scripts/build-libraw-wasm.sh` — the wrapper source is `scripts/libraw-wasm/libraw_wrapper.cpp`, licence texts in `src/core/codecs/decode/vendor/libraw/`), libheif (LGPL-3.0), libjpeg-turbo 3.0.4 (IJG + BSD-3-Clause + zlib; built by `scripts/build-jpeg-wasm.sh`, licence text in [src/core/codecs/encode/vendor/jpeg-turbo/LICENSE.md](src/core/codecs/encode/vendor/jpeg-turbo/LICENSE.md)), jxl-rs (BSD-3-Clause), hayro-jpeg2000 (Apache-2.0 or MIT) and GoPro's VC-5 decoder (Apache-2.0 or MIT), each with its licence text next to it in `src/core/codecs/decode/vendor/`, and the ONNX models listed in [src/core/ai/models/README.md](src/core/ai/models/README.md).
