# User Journey & User Flow

**Product:** RONA v2 (revamp of v1.3.0)
**Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [PRD](PRD.md) (personas P1–P6, requirements `REQ-*`) · [README](README.md)

> Diagrams use Mermaid and render on GitHub, GitLab, and most Markdown viewers.
> Flows describe **target behaviour**. Where v1.3.0 behaviour is being preserved it is marked _(baseline)_; new or changed behaviour is marked _(new)_.

---

## 1. Purpose and conventions

This document turns the PRD into concrete user experiences so that UI/UX design, the SRS, and test cases share one picture of _what the user does and what the system does in response_.

| Convention | Meaning                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `UJ-nn`    | User journey — end-to-end goal of one persona (§3)                                                 |
| `FL-nn`    | Flow diagram — system-level or interaction-level flow (§4)                                         |
| Key names  | Keyboard shortcuts follow v1.3.0 (`G` Grid, `D` Develop, `E` Loupe, `\` Before/After, `R` Crop, …) |
| `REQ-*`    | Requirement IDs from the PRD                                                                       |

Design stance shared by every journey: **the photo is the hero; the UI recedes**. Feedback is immediate, progress is always visible for long work, and every destructive action is confirmed.

## 2. Personas recap

| #   | Persona                               | Context that shapes the journey                                                |
| --- | ------------------------------------- | ------------------------------------------------------------------------------ |
| P1  | Maya — wedding photographer           | Thousands of RAWs, deadlines, mostly desktop, wants speed and batch power      |
| P2  | Rizky — travel content creator        | Mobile-first, offline, wants a fast path from capture to post                  |
| P3  | Dewi — studio editor / lead           | Shared looks, hybrid workflow with other editors, consistency across a team    |
| P4  | Andi — budget-device user             | 4 GB phone or modest laptop; tolerance for waiting is low, for crashes is zero |
| P5  | Sari — keyboard / assistive-tech user | No pointer, or screen reader / magnifier; needs every tool operable            |
| P6  | Contributor / maintainer              | Reads code, adds features, hands the project over                              |

## 3. User journeys

Each table lists the stage, the user's goal, what they do, how the system responds, pain points to design against, and the requirements involved.

### UJ-01 — First edit to export in 60 seconds (P2, new user)

| Stage     | User goal               | User actions                                   | System behaviour                                                                                                                                                                     | Pain / risk to design against             | REQ               |
| --------- | ----------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ----------------- |
| 1. Arrive | Understand what this is | Opens the URL                                  | Boot splash paints before JS; Welcome shows the mark and wordmark, "Open folder", "New project", recent projects, privacy line; GitHub, Help (desktop) and Settings at the top right | Blank screen while loading; unclear value | PRF-001, DSN-001  |
| 2. Create | Start with zero setup   | Chooses Open folder, or New project and a name | Open folder binds the project to that folder (browsers with the File System Access API, such as Chrome/Edge); New project keeps it in browser storage and opens the Import dialog    | Confusion over "where do my files go?"    | DAT-001, A11Y-001 |
| 3. Import | Get photos in           | Drops files/folder                             | Progress with counts; thumbnails appear progressively; duplicates flagged                                                                                                            | Large drops feel frozen                   | PRF-003, ARC-010  |
| 4. Open   | See one photo large     | Double-clicks a thumbnail (or presses `D`)     | Route change with "develop" motion; preview loads at project preview size                                                                                                            | Flash of empty canvas                     | DSN-004           |
| 5. Edit   | Make it look better     | Drags Exposure; optionally Auto                | Canvas updates within a frame; Auto blends the heuristic with the AI model into one undo step _(baseline)_                                                                           | Slider lag on weak devices                | PRF-003, UIK-003  |
| 6. Export | Get a file out          | `Cmd/Ctrl+Shift+E`                             | Export dialog opens with the last-used settings; on Export the file lands in the chosen destination; completion notice                                                               | Not knowing where the file went           | A11Y-005          |

### UJ-02 — Wedding cull, edit and batch export (P1)

| Stage              | User goal                   | User actions                                                                                       | System behaviour                                                                                                                    | Pain / risk                  | REQ               |
| ------------------ | --------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------- |
| 1. Ingest          | Load 3–5k RAWs              | Imports a folder recursively                                                                       | Embedded-preview decode first; thumbnails 320/640/1280; pHash duplicate skip; progressive insert                                    | Import blocks the UI         | ARC-010, PRF-004  |
| 2. Cull            | Reduce to ~500 keepers      | Keys `P`/`X`, stars `1–5` (or `Shift+1–5`), labels `6–9` (or `Shift+6–9`); filters; Survey/Compare | Virtualised grid stays smooth at 10k; ratings toggle; compare 2–4 with elimination                                                  | Grid jank; accidental reject | ARC-010, A11Y-007 |
| 3. Select edit set | Focus on ~200 heroes        | Smart collection "Picks"; custom order                                                             | Smart collections evaluate rules; drag-reorder **or** Move up/down _(new)_                                                          | Drag-only reordering         | A11Y-002          |
| 4. Hero edit       | Perfect the look            | Develop tools, masks (incl. AI Subject), Retouch                                                   | Live render; history per slider release; snapshots                                                                                  | Complex panels overwhelm     | UIK-003, ARC-007  |
| 5. Sync            | Apply look to similar shots | Selective Sync dialog; Copy edit / Paste edit; Auto-Sync; Match total exposures; Undo              | Panels chosen; crop/retouch/geometry excluded by default _(baseline)_                                                               | Overwriting per-photo work   | UIK-002           |
| 6. Deliver         | Web and print sets          | Export dialog: presets, 16-bit TIFF Adobe RGB, web JPEG sRGB                                       | Queue with progress, ETA, cancel; a second export waits its turn; an original is never replaced; worker-based; EXIF and ICC written | Long exports freeze the tab  | PRF-004, SEC-007  |
| 7. Extra (new)     | Recover richer metadata     | Imports images edited earlier elsewhere                                                            | `.xmp` develop settings are **read back** at import _(new)_                                                                         | Losing prior edits           | FTR-001           |

### UJ-03 — Studio preset pack and consistent look (P3)

| Stage              | User goal                  | User actions                                                                     | System behaviour                                                                        | Pain / risk                 | REQ              |
| ------------------ | -------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------- | ---------------- |
| 1. Load look       | Use the studio preset      | Imports `.lrtemplate`/`.xmp`/JSON preset pack                                    | Best-effort `crs:*` mapping; unmapped values noted, never silently dropped into markup  | Unclear what was not mapped | DAT-004, SEC-006 |
| 2. Preview         | Choose the right preset    | Hovers presets                                                                   | Preview renders on the current photo, fixed-ratio box, zero layout shift                | Layout jump on hover        | DSN-001          |
| 3. Apply / partial | Apply only some panels     | Saves/applies partial presets                                                    | Merges onto existing settings                                                           | Overwriting unrelated edits | UIK-002          |
| 4. Explore         | Try variants safely        | Snapshots, history jump                                                          | Named snapshots, click-to-jump                                                          | Losing a good state         | DAT-002          |
| 5. Interop         | Hand off to another editor | In a folder project, chooses Write Sidecars (project menu or Settings ▸ Storage) | Writes `.rona.json` + `.xmp` for the selected photos; reads them back on import _(new)_ | Round-trip drift            | FTR-001, DAT-004 |
| 6. Deliver         | Consistent file naming     | Export with `{OriginalName}_{Sequence}` template                                 | Batch export follows template                                                           | Filename collisions         | —                |

### UJ-04 — Offline mobile edit (P2)

| Stage            | User goal              | User actions                                             | System behaviour                                                                                                              | Pain / risk                            | REQ                |
| ---------------- | ---------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------ |
| 1. Install       | Have it like an app    | Add to Home Screen / Install                             | PWA installs; shell, fonts, WASM and models cached after first use                                                            | Models not cached before going offline | PWA-001            |
| 2. Go offline    | Work on a flight       | Opens a project with no network                          | App loads from cache; no error banners about connectivity                                                                     | False "offline" warnings               | PWA-001, SEC-007   |
| 3. Edit by touch | Edit with fingers      | Pinch, pan, double-tap, swipe; sheets                    | Bottom-sheet tools; ≥ 44 px targets; every gesture has a button alternative _(new)_                                           | Gesture conflicts; tiny targets        | A11Y-002, A11Y-003 |
| 4. Quick rating  | Rate in the field      | Long-presses the photo in Develop for stars/labels/flags | Menu at press point; also the Rate button beside Previous/Next _(new)_ (a long-press in the Library grid starts multi-select) | Long-press undiscoverable              | A11Y-002           |
| 5. Export        | Get a share-ready file | Exports to Downloads                                     | Progress notice; local completion notification                                                                                | Silent failure on low storage          | PRF-004            |
| 6. Update        | Not be disrupted       | App update becomes available                             | Toast and banner with "Update now"; otherwise it installs when the project is closed, never mid-edit _(new)_                  | Update while editing                   | PWA-001            |

### UJ-05 — Keyboard and screen-reader user completes an edit (P5)

| Stage           | User goal              | User actions                                         | System behaviour                                                                                    | Pain / risk                                  | REQ                         |
| --------------- | ---------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------- |
| 1. Orient       | Know where they are    | Tabs from a skip link; landmarks                     | Skip-link to main content; named regions (navigation, grid, panel); page title announces the screen | Unlabelled regions                           | A11Y-001, A11Y-007          |
| 2. Browse       | Find a photo           | Arrow keys in the grid; Enter to open                | Roving focus in the virtual grid; each item announces name, rating, flag, label; count of total     | Virtualised items missing from the a11y tree | ARC-010, A11Y-006           |
| 3. Choose tool  | Open the Light panel   | Tab / shortcut                                       | Focus moves predictably; single-key shortcuts can be disabled or remapped _(new)_                   | Shortcuts collide with screen-reader keys    | A11Y-007                    |
| 4. Adjust       | Set Exposure precisely | Focus slider; arrows / PageUp/Down; or types a value | Value announced on change ("Exposure plus 0.5 EV"); numeric field mirrors the slider; reset control | Drag-only precision                          | A11Y-002, A11Y-006, UIK-003 |
| 5. Judge        | Understand the image   | Reads histogram summary                              | Text summary: clipping in shadows/highlights, dominant range _(new)_                                | Histogram is a picture only                  | A11Y-006                    |
| 6. Crop         | Straighten and crop    | Opens Crop; arrow-nudges edges; numeric aspect/angle | Handles focusable; numeric fields for rect and angle; changes announced                             | Handles reachable by pointer only            | A11Y-002                    |
| 7. Export       | Deliver                | Opens Export; completes form                         | Labelled fields, error messages tied to inputs, settings remembered (no re-entry)                   | Error only shown in colour                   | A11Y-005, A11Y-001          |
| 8. Verify focus | Never lose the cursor  | Any sticky UI appears (toast, sheet)                 | Focused control is never fully hidden by the filmstrip, drawer or toast _(new)_                     | Focus obscured                               | A11Y-004                    |

### UJ-06 — Modest device, big RAW (P4)

| Stage      | User goal                 | User actions                     | System behaviour                                                                                                                                   | Pain / risk                 | REQ              |
| ---------- | ------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---------------- |
| 1. Open    | See a 24 MP RAW quickly   | Opens a RAW                      | Camera picture at once with the edit panel locked; editable on a half-size decode in a worker, then the full-quality decode replaces it (ADR-0050) | Blank canvas while decoding | PRF-002, PRF-004 |
| 2. Edit    | Keep sliders responsive   | Drags several sliders            | Coalesced rAF renders; hot paths outside React; preview capped to project preview size                                                             | Jank; battery drain         | PRF-003          |
| 3. Degrade | Still work without WebGPU | Uses an older phone              | WebGPU → WebGL2 → Canvas 2D preview of core adjustments; a small notice explains reduced fidelity                                                  | Silent quality drop         | C-06, PRF-002    |
| 4. AI      | Denoise once              | Enhancement ▸ Denoise (RAW only) | Tiled inference off the main thread; progress and **cancel**; warns about time on this device                                                      | Tab freeze; out-of-memory   | PRF-004, SEC-004 |
| 5. Recover | Not lose work on OOM      | Browser reclaims memory          | State persisted per slider release; reopen restores the last committed edit                                                                        | Lost edits                  | DAT-002          |

### UJ-07 — Returning v1.3 user upgrades to v2 (all personas)

| Stage      | User goal             | User actions                                               | System behaviour                                                                                       | Pain / risk                | REQ              |
| ---------- | --------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------- | ---------------- |
| 1. Notice  | Know an update exists | Sees the update notice                                     | "A new version of RONA is available": update now, or it installs when the project is closed            | Surprise reload            | PWA-001          |
| 2. Open    | Continue as before    | Opens an existing project                                  | Schema version detected; **backup created**; migration runs; settings, presets and shortcuts preserved | Data loss; slow first open | DAT-001, DAT-002 |
| 3. Verify  | Trust the result      | Spot-checks photos                                         | Edits render identically (golden-tested); ratings, labels, keywords, collections intact                | Visual drift               | TST-001, PRF-001 |
| 4. Recover | Undo the upgrade      | Opens the previous build's URL (there is no in-app switch) | The pre-migration backup of the database is kept beside the project                                    | Being locked in            | DAT-003          |

### UJ-08 — When things go wrong (P1–P4)

| Situation                                 | Expected experience                                                                                                                                           | REQ              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Project folder permission expired         | After a reload, "Allow access and resume" or "Back to projects"; if access is refused or the folder is gone, the project does not open and nothing is written | DAT-001          |
| Database write interrupted (crash)        | On next open, recover from `.bak`; explain what happened in one sentence _(baseline)_                                                                         | DAT-002          |
| Tab dies before the save                  | Finished edits are replayed from the edit journal on the next open; edits that lose to a newer version are kept in a file beside the project                  | DAT-002          |
| Project changed outside RONA              | Reloads in place; with unsaved changes, asks Reload or Keep mine and keeps the other version as a file                                                        | DAT-002          |
| Original moved or deleted                 | The thumbnail stays, marked "original file not found"; Develop shows the preview as view-only                                                                 | DAT-001          |
| Storage full                              | Non-blocking error with what failed and what is still safe; no partial silent writes                                                                          | PRF-004          |
| Unsupported or corrupt file               | That file is skipped with a reason; the rest of the batch continues _(baseline)_                                                                              | SEC-006          |
| AI model missing or fails integrity check | Auto falls back to the heuristic; AI features show "Model not installed" instead of failing silently _(new: message)_                                         | SEC-004, FTR-009 |
| GPU context lost                          | Renderer is recreated; the last committed edit is re-rendered; user is told only if recovery fails                                                            | C-06             |
| A user asks for help                      | "Copy diagnostics" produces a local text bundle to paste into a bug report; nothing is sent _(new)_                                                           | FTR-008          |

### UJ-09 — A new engineer adds a feature (P6)

| Stage        | Goal                     | Actions                                        | System / repo behaviour                                                                                                                                                          | REQ              |
| ------------ | ------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 1. Start     | Run it                   | `bun install && bun run dev`                   | Dev server with cross-origin isolation headers works with no extra setup                                                                                                         | DEV-001          |
| 2. Learn     | Understand the structure | Reads `CONTRIBUTING.md` and the docs           | It explains `app / features / core / shared`, the public-API rule and the gotchas list                                                                                           | DEV-001, DEV-002 |
| 3. Build     | Add a feature slice      | Follows the "adding a feature" recipe          | Creates `features/<name>/` with `routes.ts` or `index.ts`, `pages / components / …`, `locales/{en,id}.ts` and `tests/`                                                           | ARC-001          |
| 4. Guardrail | Avoid a bad import       | Imports another feature's internals by mistake | Lint fails with a message pointing to the public API                                                                                                                             | ARC-002          |
| 5. Prove     | Trust the change         | Runs `bun run ci`                              | `bun run ci` runs lint, typecheck, tests with coverage, guards, build and size budgets; golden-image and axe are Playwright suites (`bun run test:golden`, `bun run test:flows`) | TST-001…005      |
| 6. Ship      | Merge                    | Opens a PR                                     | Conventional Commit, docs and ADR updated in the same PR                                                                                                                         | DEV-002, DEV-003 |

### UJ-10 — Switch language between English and Indonesian (P1–P5)

| Stage        | Goal                               | User actions                             | System behaviour                                                                                                                     | Pain / risk                              | REQ               |
| ------------ | ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------- |
| 1. First run | Get the app in a familiar language | Opens the app                            | Locale chosen from the browser language (Indonesian if it is the primary language, otherwise English); `<html lang>` set accordingly | Wrong language on first screen           | I18-002, I18-003  |
| 2. Change    | Switch manually                    | Settings ▸ Appearance ▸ Language         | UI changes immediately without reload; choice persists; open dialogs keep their state                                                | Reload loses work                        | I18-002           |
| 3. Read      | Understand every label             | Uses any screen                          | No untranslated or clipped text; photographic notation (ƒ/2.8, 1/250 s, ISO) is unchanged                                            | Truncated buttons in the longer language | I18-004, I18-005  |
| 4. Enter     | Type numbers                       | Enters `0,5` or `0.5` in a numeric field | Both are accepted in the Indonesian locale; coordinates require `lat, lon` in decimal degrees with `.`                               | Decimal comma misread                    | I18-005, I18-006  |
| 5. Assistive | Hear the right language            | Uses a screen reader                     | Labels and live announcements are localised; the document language is announced correctly                                            | Announcements stay in English            | I18-003, A11Y-006 |

## 4. Flow diagrams

### FL-01 — App start and project open

```mermaid
flowchart TD
  A["Open app (static shell)"] --> B["Pre-paint theme + boot splash"]
  B --> C["Mount React, init storage, register service worker"]
  C --> D["Welcome: recent projects, Open folder, New project"]
  D --> E{"Open a project"}
  E --> F{"Project mode"}
  F -- "Directory" --> G{"Handle permission granted"}
  G -- "Yes" --> H["Read .rona-db.json"]
  G -- "No" --> I["Ask for permission"]
  I -- "Granted" --> H
  I -- "Refused or folder missing" --> J["Do not open, write nothing, tell the user"]
  F -- "OPFS" --> K["Read database from OPFS"]
  H -- "Corrupt or partial" --> P["Recover from .bak"]
  P --> L
  H --> L{"Schema version"}
  K --> L
  L -- "Current" --> M["Hydrate store"]
  L -- "Older" --> N["Create backup, run forward migration"]
  N --> M
  L -- "Newer than this app" --> O["Do not write; open read-only with notice"]
  M --> J2["Replay journaled edits no save holds"]
  J2 --> Q["Library"]
  D -- "Open Folder (picked, no stored handle)" --> R{"Read .rona-db.json / .bak"}
  R -- "Found" --> S["Load as source of truth, keep a foreign .bak, reconcile with files by relative path"]
  S --> M
  R -- "Missing" --> T["New project, import everything"]
  R -- "Corrupt" --> U["Open nothing, write nothing, tell the user"]
  O --> Q
```

### FL-02 — Import

```mermaid
flowchart TD
  A["Choose folder, drop files, or pick files"] --> B["Scan (recursive if enabled)"]
  B --> C{"Supported format"}
  C -- "No" --> D["Skip file, record reason"]
  C -- "Yes" --> E{"RAW"}
  E -- "Yes" --> F["Decode embedded preview (fallback: half-size demosaic)"]
  E -- "No" --> G["Decode with browser or TIFF decoder"]
  F --> H["Read EXIF / metadata"]
  G --> H
  H --> I["Generate thumbnails 320 / 640 / 1280 + preview"]
  I --> J{"Duplicate by perceptual hash (before insert)"}
  J -- "Yes and skip enabled" --> D
  J -- "No" --> J2{"Folder project and file outside the folder"}
  J2 -- "Yes" --> J3["Copy it and its sidecars into the folder, never overwriting"]
  J3 --> K["Insert ImageRecord in growing batches 1, 2, 4, 8 (in file order)"]
  J2 -- "No" --> K
  K --> L["Read sidecar edits if present (XMP read-back)"]
  L --> M["Debounced save of project database"]
  D --> N["Summary: imported, skipped, reasons"]
  M --> N
  N --> P{"RAWs imported with edits (sidecar)"}
  P -- "Yes" --> Q["Step 2, background: decode those RAWs, fit the camera look, render their thumbnails (idle, cancellable)"]
  Q --> S["Job ends"]
  P -- "No" --> S
  S --> T["Other RAWs show the camera JPEG; a RAW is decoded when opened in Develop (ADR-0033)"]
```

While it runs, one activity card (ActivityPanel, every screen size) shows the job's steps (Importing photos → Preparing
photos for editing), a progress bar, the photo being read, why the step exists, the time left, a message when it waits
behind other work, and a cancel (ADR-0028). The Import dialog closes when the import starts so the Library fills up
behind it. A second import waits for the first, and closing or switching the project during an import asks before stopping it
(imported photos stay). A folder that cannot be written to refuses a photo from outside it. A project opened from a folder moved from another device rebuilds its missing thumbnails first, those on
screen before the rest, each tile filling in as its picture is ready (same card: Rebuilding previews → Preparing photos for editing; ADR-0027).

### FL-03 — Edit, render and persist (interaction loop)

```mermaid
sequenceDiagram
  actor U as User
  participant S as Slider / control
  participant ST as Zustand store
  participant R as Render pipeline hook
  participant G as GPU renderer (engine)
  participant DB as Persistence (db-sync)
  U->>S: drag, key press, or typed value
  S->>ST: set adjustment (live value)
  ST-->>R: renderVersion changes
  R->>G: one rAF-coalesced render
  G-->>U: updated canvas (a half-size draft while the control is dragged)
  G-->>ST: histogram sample (throttled)
  U->>S: release or confirm
  S->>ST: commit labeled history entry
  ST-->>G: final full-size render
  ST->>DB: journal the finished edit at once
  ST->>DB: debounced atomic save
  DB-->>ST: save status (idle, saving, saved, error)
```

### FL-04 — Auto

```mermaid
flowchart TD
  A["User presses Auto"] --> B["Sample the active photo"]
  B --> C["Histogram heuristic"]
  C --> D["CNN, waited for a few seconds at most"]
  D --> E{"Model available, passes the integrity check and answers in time"}
  E -- "No" --> F["Use the heuristic alone"]
  E -- "Yes" --> G["Blend heuristic and model per parameter"]
  F --> H{"Same photo still the target"}
  G --> H
  H -- "Yes" --> I["Tween sliders about 400 ms"]
  I --> J["Commit one 'Auto Enhance' history entry"]
```

### FL-05 — AI mask (Select Subject / Background)

```mermaid
flowchart TD
  A["Masking panel: Select Subject or Background"] --> B["Person detector finds highest-confidence box"]
  B --> C{"Person found"}
  C -- "Yes" --> D["Segment padded crop"]
  C -- "No" --> E["Segment whole photo"]
  D --> F["Soft coverage map"]
  E --> F
  F --> G{"Background selected"}
  G -- "Yes" --> H["Invert coverage"]
  G -- "No" --> I["Keep coverage"]
  H --> J["Save PNG mask asset in project storage"]
  I --> J
  J --> K["Upload as GPU texture, join mask pass"]
  K --> L["User adjusts per-mask Light and Color, combine mode, density"]
```

### FL-06 — AI Enhancement (denoise / super-resolution)

```mermaid
flowchart TD
  A["Context menu ▸ Enhancement, or the AI buttons in Detail"] --> B{"Selection contains RAW files"}
  B -- "No" --> C["Menu item disabled"]
  B -- "Yes" --> D["Choose one operation and duplicate or replace"]
  D --> E["Queue operation (non-RAW skipped, count shown)"]
  E --> F["Tiled inference off the main thread"]
  F --> G["Progress and Cancel available"]
  G -- "Cancel" --> H["Stop, keep original untouched"]
  G -- "Complete" --> I["Bake best-effort DNG, add Enhanced badge"]
```

### FL-07 — Export (single and batch)

```mermaid
flowchart TD
  A["Open Export dialog (button or Cmd/Ctrl+Shift+E)"] --> B["Choose format, size, sharpening, metadata switches, watermark (editor view: live preview, 3x3 position dots), save-to and file name"]
  B --> C["Validate settings (errors tied to fields)"]
  C --> D["Queue photos sequentially, after any export already running"]
  D --> E["Worker renders with same shaders and grain seed"]
  E --> F["Convert colour space, encode, write EXIF/ICC"]
  F --> G["Write file to destination, under a numbered name rather than over an original"]
  G --> H{"More photos"}
  H -- "Yes" --> E
  H -- "No" --> I["Completion summary and notification, Retry for failed photos"]
  E -- "Error" --> J["Record per-file error, continue"]
  J --> H
  D -- "Cancel" --> K["Stop after current file, summary"]
```

### FL-08 — Preset and sync

```mermaid
flowchart TD
  A["Choose preset or open Sync dialog"] --> B["Select panels to apply (crop, retouch, geometry off by default)"]
  B --> C["Select target photos"]
  C --> D["Merge onto each photo's settings (validated, clamped)"]
  D --> E["One history entry per photo"]
  E --> F["Each target's thumbnail re-renders at once, with a per-photo status badge"]
  F --> G["Toast Undo or Ctrl/Cmd+Z in Library restores every target"]
```

### FL-09 — Update and upgrade

```mermaid
flowchart TD
  A["Service worker finds new version"] --> B{"Project open"}
  B -- "No" --> D["Apply update and reload"]
  B -- "Yes" --> C["Toast and banner: Update now"]
  C -- "Update now" --> D
  C -- "Ignored" --> E["Keep current version until the project is closed"]
  E --> D
  D --> G["Open project: detect schema version"]
  G -- "Older" --> H["Backup, run forward migration"]
  H --> J["Continue"]
  G -- "Current" --> J
  G -- "Newer than this app" --> K["Open read-only with notice"]
```

### FL-10 — Degradation and failure matrix

| Failure                                      | Detection                                             | Fallback                              | User message                                    |
| -------------------------------------------- | ----------------------------------------------------- | ------------------------------------- | ----------------------------------------------- |
| WebGPU unavailable                           | Adapter request fails                                 | WebGL2                                | None (Settings shows backend)                   |
| WebGL2 unavailable                           | Context creation fails                                | Canvas 2D preview of core adjustments | Notice: reduced preview                         |
| OffscreenCanvas-WebGL2 missing (some Safari) | Feature check                                         | In-process export                     | None; export may be slower                      |
| OPFS missing                                 | Feature check                                         | IndexedDB                             | None                                            |
| Directory binding unsupported                | Feature check (Firefox, Safari)                       | OPFS import-copy mode                 | One-line explanation at project creation        |
| RAW decode fails                             | Exception in worker                                   | Skip file, continue batch             | File listed with reason                         |
| Model missing / hash mismatch                | HEAD probe / manifest check                           | Heuristic Auto; feature disabled      | "Model unavailable" message                     |
| Cross-origin isolation missing               | `crossOriginIsolated === false` (in Copy diagnostics) | None; what needs threads fails        | Per-file failure reason; host-configuration fix |

## 5. Screen inventory and navigation

### 5.1 Screens and overlays

| Screen / overlay   | Purpose                                                                                    | Reached from                                              | Phone layout                                                       |
| ------------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------ |
| Welcome            | Recent projects (rename, delete), Open folder, New project                                 | App start                                                 | Single column                                                      |
| Library            | Grid, sidebar (collections, smart collections, keywords, filters), metadata                | Welcome, `G`                                              | Sidebar is an overlay drawer                                       |
| Develop            | Viewer, left panel, tool rail and adjustment panel, filmstrip                              | Library (`D`, double-click)                               | Docked bottom sheet and bottom tool bar; no filmstrip              |
| Compare / Survey   | Side-by-side 2–4 photos, overlay mode                                                      | Library selection                                         | Not offered in the toolbar                                         |
| Import dialog      | Drop zone, options                                                                         | Welcome (New project), Library                            | Bottom sheet                                                       |
| Export dialog      | Output settings, progress                                                                  | Library, Develop, `Cmd/Ctrl+Shift+E`                      | Bottom sheet                                                       |
| Sync dialog        | Panel checklist for sync, Match total exposures                                            | Grid / filmstrip                                          | Bottom sheet                                                       |
| Enhancement        | Denoise / super-resolution options                                                         | Context menu, Detail's AI buttons                         | Detail's AI chip in the sheet                                      |
| Settings           | About, Appearance, Shortcuts, Performance, Storage, MCP, Changelog                         | Top bar; Welcome footer's About                           | **Dialog** (confirmed), centred on phones too; no Shortcuts or MCP |
| Keyboard shortcuts | The shortcut list and rebinding                                                            | `?` key; the Help (`?`) button opens Settings ▸ Shortcuts | Hidden (no Help button)                                            |
| Suite workflow     | How NATA, RONA and KALA share one folder; step 4 is "AI agent (optional)" (Settings > MCP) | Settings ▸ About                                          | Dialog                                                             |

### 5.2 Navigation model

```mermaid
stateDiagram-v2
  [*] --> Welcome
  Welcome --> Library: open or create project
  Library --> Develop: double-click or D
  Develop --> Library: G
  Library --> Compare: compare action
  Compare --> Library: close
  Library --> Welcome: close project
  Library --> Library: switch project
  state Overlays {
    Import
    Export
    Sync
    Enhancement
    Settings
  }
  Library --> Overlays
  Develop --> Overlays
```

Routing uses typed path URLs (`/welcome`, `/p/<project>/library`, `/p/<project>/develop/<photo>`) on the wouter router (REQ-ARC-009 as amended by ADR-0020); a refresh reopens the same project and photo. Back/Forward must move between Welcome, Library and Develop; overlays close on Back before navigation changes.

### 5.3 Screen states to specify in the UI/UX document

Every screen defines: **empty**, **loading**, **partial** (progressive), **error**, **offline**, **read-only**, **permission needed**, and **degraded-GPU** states.

## 6. Interaction alternatives (WCAG 2.5.7 Dragging Movements and 2.1.1)

Every interaction that relies on dragging, path-based gestures, long-press, or multi-touch must have a single-pointer or keyboard alternative. This table is the source for REQ-A11Y-002 acceptance tests.

| Interaction (v1.3.0)                                                | Alternative to provide                                                                                                                      | Announcement (live region)      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Drag a slider thumb                                                 | Arrow keys (step), Shift+arrow (large step), PageUp/PageDown, numeric input, visible reset button                                           | "Exposure, plus 0.5 EV"         |
| Drag histogram zones to adjust tones                                | Focusable zones with arrow-key adjustment; the same values available in the panel                                                           | "Highlights minus 10"           |
| Drag crop handles / move crop rect                                  | Focusable handles with arrow nudge (Shift = larger); numeric fields for position, size, aspect and angle                                    | "Crop, width 4200, height 2800" |
| Drag gradient gizmo handles (linear/radial)                         | Numeric fields for position, angle, feather; arrow-nudge on the focused handle                                                              | "Radial mask, angle 30 degrees" |
| Paint brush strokes                                                 | Brush remains pointer-based (inherently spatial); provide **AI Subject/Background** and range masks as alternatives, plus numeric gradients | "Mask added"                    |
| Move clone/heal source and destination                              | Numeric offset fields and arrow nudge for the focused spot                                                                                  | "Spot 1 offset 24, minus 12"    |
| Drag-reorder collections, smart collections, photos in a collection | "Move up / Move down / Move to top" menu items and shortcuts                                                                                | "Moved to position 3 of 12"     |
| Pinch zoom, two-finger rotate view                                  | Zoom in / out / fit / 100% buttons; rotate-view remains optional                                                                            | "Zoom 200 percent"              |
| Swipe left/right between photos                                     | Previous / Next buttons and arrow keys                                                                                                      | "Photo 12 of 240"               |
| Long-press for quick rating                                         | Same choices in the context menu and in a visible rating control                                                                            | "Rated 4 stars"                 |
| Edge-swipe to open drawer                                           | Visible menu button                                                                                                                         | "Sidebar opened"                |
| Drag-and-drop import                                                | "Choose files / Choose folder" buttons                                                                                                      | "Import started, 48 files"      |

Single-character shortcuts (`G`, `D`, `E`, `P`, `X`, `U`, `R`, `Q`, `K`, `M`, and others) follow WCAG 2.1.4: they can be turned off or rebound in Settings ▸ Shortcuts (or the Keyboard Shortcuts dialog), and are inactive while a text field has focus.

## 7. Focus and landmarks (summary; full spec in UI/UX document)

| Screen  | Landmarks                                                                                                 | Initial focus                                    | Notes                                                |
| ------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| Welcome | `main`                                                                                                    | None on first load; `main` after a screen change | Skip-link first                                      |
| Library | `banner`, `navigation` (sidebar), `main` (grid), `complementary` (metadata)                               | Grid                                             | Roving focus in the virtualised grid                 |
| Develop | `banner`, `navigation` (left panel), `main` (canvas), `complementary` (adjustments), `region` (filmstrip) | Canvas                                           | Focus never obscured by filmstrip or toasts (2.4.11) |
| Dialogs | `dialog` with label and description                                                                       | First invalid or first field                     | Focus returns to the trigger on close                |

## 8. Traceability matrix

| Journey | Personas | Primary requirements                             | Flows                 |
| ------- | -------- | ------------------------------------------------ | --------------------- |
| UJ-01   | P2       | PRF-001…003, UIK-003, DSN-001/004                | FL-01, 02, 03, 07     |
| UJ-02   | P1       | ARC-010, PRF-003/004, A11Y-002, FTR-001, FTR-002 | FL-02, 03, 05, 07, 08 |
| UJ-03   | P3       | DAT-004, SEC-006, FTR-001                        | FL-02, 08             |
| UJ-04   | P2       | PWA-001, A11Y-002/003, SEC-007                   | FL-01, 03, 07, 09     |
| UJ-05   | P5       | A11Y-001…008, UIK-003, ARC-010                   | FL-03, 07             |
| UJ-06   | P4       | PRF-002…004, SEC-004                             | FL-03, 06, FL-10      |
| UJ-07   | All      | DAT-001…003, PWA-001, TST-001                    | FL-09                 |
| UJ-08   | P1–P4    | DAT-001/002, SEC-004/006, FTR-008/009            | FL-01, FL-10          |
| UJ-09   | P6       | ARC-001/002, DEV-001…003, TST-001…005            | —                     |
| UJ-10   | P1–P5    | I18-001…006, A11Y-006                            | —                     |

## 9. Open questions

| ID   | Question                                                                                                         | Impact           |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ---------------- |
| Q-07 | **Resolved:** Settings is a dialog.                                                                              | —                |
| Q-09 | Should the brush tool get an accessibility-specific alternative beyond AI masks and gradients?                   | §6, REQ-A11Y-002 |
| Q-10 | Should quick rating and label keys stay as they are when a screen reader is detected, or be disabled by default? | §6, REQ-A11Y-007 |

## 10. Revision history

| Version | Date       | Change                                                         |
| ------- | ---------- | -------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft aligned to PRD 0.1                                 |
| 0.2     | 2026-09-19 | Added UJ-10 (language switching); aligned to PRD 0.2           |
| 0.3     | 2026-09-19 | Settings confirmed as dialog; aligned to PRD 0.3 and UI/UX 0.1 |
