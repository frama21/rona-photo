# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.16.0] - 2026-12-24

### Added

- **More photo formats open, edit and export.** JPEG XL (`.jxl`), JPEG 2000 (`.jp2`, `.j2k`, `.j2c`), `.jfif` and `.hif`;
  Sigma `.x3f`, GoPro `.gpr` and older RAW files (`.crw`, `.sr2`, `.srf`, `.erf`, `.mrw`, `.mef`, `.mos`, `.dcr`, `.kdc`);
  and DNGs whose raw data is JPEG XL (recent Samsung and iPhone files). RONA has its own decoders for them, compiled to
  WebAssembly from open source (jxl-rs, hayro-jpeg2000, GoPro's VC-5 decoder; no Adobe code) and loaded only when a file
  needs one. Their output matches the reference decoders sample for sample on lossless files (ADR-0059). Sigma files use
  their own white balance, lens shading and as-shot temperature, Kodak `.dcr` files their own exposure level, and CMYK
  JPEG 2000 is converted through its embedded profile.
- **Photos with more than 8 bits keep their precision.** 16-bit TIFF, 10 and 12-bit HEIF, JPEG XL and JPEG 2000 are edited
  and exported from half floats, as RAW already was, so a lifted shadow no longer shows steps. Edits of 8-bit photos do
  not change.
- **RONA says when it shows the camera's own JPEG.** If a RAW's data cannot be read on the device, Develop, the info panel
  and the Library's metadata panel say that edits and export use the embedded JPEG. This was only in the console before.

### Fixed

- **Library tiles no longer stay blank after a project is opened without its previews** (a folder from another device or
  browser, or cleared browser storage). The previews were rebuilt, but a tile already on screen only noticed after it was
  mounted again, for example by opening Develop and coming back. Every tile, filmstrip cell and compare view now shows its
  picture as soon as the file is written.
- **Transparent photos export as Develop shows them**, over black; some formats exported over white or with raw edge
  colours.
- **8-bit TIFFs imported from now on follow their orientation tag and colour profile.** Photos imported before keep the
  look they were edited with.
- **The focus ring of the first rating star is no longer cut off** in Develop's info panel.
- **A RAW that falls back to the camera's JPEG keeps its rotation**, and RONA tries its raw data once per session instead
  of on every open, thumbnail and zoom.

### Changed

- **RAW files finish opening much sooner.** The slow decoding steps use up to four processor cores with the same pixels as
  before, a file is opened once for its quick and its full decode instead of twice, and the colour match to the camera's
  picture is about 1.8 times as fast, runs once and no longer holds up the page. On a Galaxy Note10 a Leaf `.mos` went
  from 20.6 to 5.6 s, a Sony `.srf` from 11 or more to 3.9 s and a GoPro `.gpr` from 12.5 to 7.7 s.
- **DNGs and Sigma files without a colour mosaic open in about half the time.** They were decoded twice, first at "half
  size", which saves nothing on such files (a 43 MB Samsung DNG on a Galaxy Note10: 20.9 s to 11.4 s).
- **Rebuilding previews starts with the photos you are looking at.** The photos on screen come first, and the order follows
  when you scroll or open another collection; before, a small collection waited for the whole project. Each photo's sizes
  are written side by side (imports too), and looking for missing previews checks 32 photos at a time.
- **Rebuilding the previews of Canon CR2 and Panasonic RW2 files is faster on phones.** The camera's JPEG is read from the
  start of the file and decoded by the browser, without starting LibRaw; the pictures are the same, pixel for pixel. On a
  Galaxy Note10 an 18 MP CR2 went from 1.5 to 0.9 s and an LX7 RW2 from 0.8 to 0.3 s. A desktop that rebuilds two photos
  at a time gains nothing. Other RAW formats, and files whose JPEG is missing, too small or of another shape, go through
  LibRaw as before.

## [2.15.1] - 2026-12-20

### Changed

- **Toolchain: Bun 1.5.0 and TypeScript 7.1.** `package.json` (`packageManager`, `engines`, `@types/bun`, `typescript` `~7.1.2`)
  and the `Dockerfile` follow: the `deps` stage is now `oven/bun:1.5.0-alpine` (the version written in the `FROM` line, `git` from `apk`), the same base as NATA and 34 MB smaller than `slim`. TypeScript 7.1 made its
  compiler API public: the guard scripts import `typescript/ast` and `typescript/async` (it was `typescript/unstable/*`),
  and `scripts/ts-parse.ts` parses with `createSourceFile` instead of a virtual project. Bun 1.5 names snapshot keys
  `describe > test`, so `persisted-store.test.ts.snap` was renamed (same values). No change to the app.

### Security

- **`bun audit` clean again.** Two `overrides` in `package.json`: `cross-spawn` `>=7.1.1` (7.1.2; Windows command and argument injection, reached through `@modelcontextprotocol/sdk`) and `minimatch` `>=11.0.10` (11.0.19; cache-key weighting bypass, reached through `vite-plugin-pwa`).

## [2.15.0] - 2026-12-20

### Added

- **Custom label colours.** The Label field of the metadata panel ends with a rainbow cell that opens a colour picker
  (saturation and brightness area, hue slider, hex field, eyedropper where the browser has one). The label is stored as
  `#rrggbb`, shown on the grid, the filmstrip and the quick menu, and the Library filter has a "Custom" chip that matches
  any custom label. A custom label is not written to `xmp:Label`, which only knows the five standard names.

### Changed

- **The Label row of the metadata panel is one line.** Its circles are 22 px, 8 px apart and spread across the panel, so the seven cells (no label, five colours, custom) no longer wrap onto a second row. In the Library filters the Labels dots sit on their own line under the title, spread across the sidebar, instead of crowding next to it.
- **The "Delete N rejected from disk…" button is gone from the Library filters.** Rejected photos are still deleted from disk through the photo menu (Remove, Delete from disk).
- **The shared catalog `.creative-suite.json` is `schemaVersion` 2** (labels may be a hex colour). A version 1 file is
  still read and is rewritten as version 2; builds that only know version 1 open a version 2 file read-only.
- The MCP tools `set_marks` and `list_photos` accept a lowercase `#rrggbb` as a label, and `custom` as a label filter.

## [2.14.0] - 2026-12-17

Nothing you did is lost or ends up on the wrong photo when two things happen at once: edits survive a tab that dies,
imports and exports wait their turn, and a batch of fixes closes the places where one project could write into another.
The engine now stands on its own (headless core, ADR-0058), the app looks the same, and the project's tooling moved
to bun.

### Added

- **Edits survive a tab that dies.** Every finished edit is noted at once and put back the next time the project opens,
  instead of waiting for the save about a second later. If the project was saved elsewhere in the meantime, the edits
  that do not fit that version are kept in a file beside it.
- **Leaving a project during an import asks first.** Closing it or opening another one offers to stop the import; the
  photos already imported stay.
- **Imports and exports wait their turn.** A second one starts when the first has finished, and the status bar says it
  is waiting.

### Changed

- **bun runs everything.** bun replaces pnpm (`bun install`, `bun run <script>`; dependency versions are unchanged),
  `bun test` replaces Vitest and jsdom gives way to happy-dom, `bun check` replaces `tsc`, and `bun fmt` replaces
  Prettier (its options and ignore list moved from `.prettierrc` and `.prettierignore` into `bunfig.toml`). Every
  package script runs on bun, not on a Node found by shebang. The production image and the tooling image run on bun
  alone, and the production one serves with `nginx-unprivileged` as a non-root user.
- **The tests run in about a minute instead of two, and cover every line of the app.** The engine, stores, hooks,
  shared helpers, each feature's logic and all the screens are covered by a test, which took about 1,800 new ones
  (4,235 in all). Coverage comes from bun's `lcov`, and the coverage gate sits at 100% for every area.
- **SonarQube is at zero issues.** `sonarqube/` holds the scan config, `bun run sonar:setup` (server, admin password,
  token, MCP server), `bun run sonar` and `bun run sonar:export` (the open issues as Markdown). The 325 findings of the
  first scan were fixed: long functions split, nested ternaries removed, stable React keys, and tests that name the
  exact value they expect.
- **Leaving the page** with unsaved work still asks first, now with `preventDefault` alone (the old `returnValue`
  is deprecated).
- **Welcome screen on a phone.** The privacy line, About and the version are centred and separated by dots, and
  "Opening project…" and the import progress sit in the middle.
- The app downloads less before the first screen, and a project with thousands of photos opens faster.
- **An export never replaces an original.** With the same name and format beside the original, the new file gets a
  number (`photo-1.jpg`). A file from an earlier export is still replaced as before.
- **Undoing a batch edit** leaves photos you edited since as they are, and keeps ratings and other marks given since.
  The message says how many were left alone.
- **Reload and Keep mine**, asked when a project changed outside RONA, keep the version that was not used as a file
  beside the project.
- **AI agents** are told RONA is busy while you drag a Develop control.
- **AI models** are stored once on your device (they used to be kept twice), and an update downloads only the model
  that changed. Models you already have are not downloaded again.

### Fixed

- On a device without WebGL2 or WebGPU, the photo in Develop and the preset and snapshot previews stayed blank
  instead of using the CPU.
- On a device without WebGL2 or WebGPU, exporting ignored flips and left black areas after a rotation or a
  straighten. It now applies the same geometry as the GPU.
- A second export started during the first one could leave both without any file.
- Photos from an import still running could be added to the project opened next.
- A thumbnail or LUT still being made while you switched projects could be written to, or read from, the other one.
- A photo removed while it was being exported was still recorded in the shared catalog.
- Two tabs on one project could overwrite each other's edits; the later one now asks.
- "Saved" was shown while the newest edit had not been written yet.
- In browser-storage projects of more than 1,000 photos, a part of the project file that could not be read was skipped
  and then lost with the next save. It is now read from its backup; if that fails too, the project opens read-only.
- A backup is also used when the project file is missing, and a backup that cannot be written is reported.
- Opening two projects quickly could show the one clicked first.
- Auto, Auto WB, Auto Upright, Remove CA, AI masks, imported LUTs and a slider still held wrote to the photo open at the
  end instead of the one they were started on.
- AI Enhance could write into another project, or undo edits made while it ran.
- Masks removed by a reset or a batch undo came back with the next edit.
- An older LUT could replace a newer one on screen, and a photo could go blank while its image was still in use.
- A closing message could leave an invisible area that blocked clicks below it.
- AI features could fail offline after their first use, because the cached runtime was not found again.
- Opening a folder whose project had changed elsewhere could keep your unsaved edits in the browser instead of in a
  file beside the project, where the message said they were.
- In a folder project, a photo added from outside the folder was not copied into it and was missing when the project
  was opened again. It is now copied into the folder; an existing file is never written over. A folder that cannot be
  written to refuses the photo instead of listing one that is not there.
- The "Background (AI)" mask did not reach outside the box around the detected person. Masks made before this need to
  be generated again.
- A heal spot crossing the right or bottom edge of a photo came out dark.
- In browser storage, a photo from a subfolder could not be saved.
- A photo or thumbnail rewritten while it was being loaded could keep showing its old version.
- Full-resolution zoom could show empty tiles after one failed re-read of the photo.
- An export that was cancelled or failed after a lost graphics context did not release its memory.

## [2.13.0] - 2026-12-14

Install RONA from Settings, rename a project from the recent list, GitHub links, a Help button that opens the
shortcuts, a tidier About, Suite workflow and Shortcuts, and no more "Lightroom" wording.

### Added

- **Install RONA** in Settings > About, beside Suite workflow, until RONA is installed: it opens the browser's install
  prompt, or, when the browser has not offered one, a toast says where the browser's own install option is.
- **GitHub links.** Settings > About has a GitHub icon button after Copy diagnostic info, and Welcome one
  before Help; both open RONA's repository in a new tab.
- **Rename project from the recent list.** Welcome's ⋮ menu on a recent project has Rename project above Delete
  project. The name is written into the project itself (its folder's `.rona-db.json`, or browser storage), so it stays
  when the project opens; a folder project asks for folder access when needed.
- **Suite workflow links.** The NATA and RONA step titles open their web apps (`nata.frama.my.id`, `rona.frama.my.id`)
  in a new tab; KALA carries a "Coming soon" badge.

### Changed

- **Help opens Settings > Shortcuts.** The desktop Help button (?) is no longer a menu: one click opens Settings on
  Shortcuts, and its name and tooltip read "Keyboard shortcuts". Copy diagnostic info and About RONA are in Settings >
  About.
- **Settings > About** is laid out as NATA's: app, project and privacy as groups split by a line, then Suite workflow,
  Install RONA, Copy diagnostic info and GitHub.
- **Suite workflow dialog** steps match NATA's: number, title over its text, the badge at the right end; "You are here"
  is an accent badge.
- **Settings > Shortcuts** (and the Keyboard shortcuts dialog) is easier to read: group titles with a line under them,
  a thin line between rows, roomier rows, and where a shortcut works (Develop, Library) on a line under its name.
- **Welcome:** the Open folder frame's content is centred, 16 px between the buttons and the hint (no empty space kept
  for the New project name row).
- **No "Lightroom" wording.** The README, product and design docs, the package description, code comments, test names
  and the `.lrtemplate` import error no longer name Lightroom; sidecars are called camera-raw (`crs:`) XMP. Reading and
  writing `.xmp` sidecars and importing `.lrtemplate` presets work as before.

### Removed

- **Settings on a phone has no Shortcuts and no MCP** (the phone layout: narrower than 1024 px or without a mouse).
  Before, MCP was hidden only on touch devices and Shortcuts showed everywhere.
- **The separate Close project button** in the top bar, on desktop and phone. Close project stays in the project menu.

## [2.12.0] - 2026-12-14

Tone curve and a Global colour grading wheel, faster RAW opening, thumbnails that always show the edit, exports that
match Develop, MCP for any AI agent, and a calmer phone layout.

### Added

- **Double tap resets a parametric curve split.** In Light > Curve > Parametric, a double click or double tap on one
  of the three handles under the graph puts it back at its default (25, 50 or 75 %), as a slider does; one undo step.
- **Color grading: Global wheel.** A fourth wheel next to Highlights: it tints and brightens the whole image at full weight, without Blending or Balance. The zones are round icon tabs (Shadows, Midtones, Highlights | Global) on desktop and phone. Read and written in XMP as `crs:ColorGradeGlobalHue/Sat/Lum`; older photos and presets get a neutral Global.
- **Tone curve** (ADR-0052). Light has a Curve button (the row is now Auto · Curve · reset) that opens a curve editor in
  the panel on desktop and a full-screen Curve mode on the phone (the graph over the photo, a Curve bar with round
  channel buttons and Done): point curves for RGB, Red, Green and Blue (press to add a point, drag, press twice or
  Delete to remove, arrows to nudge) and a parametric curve (drag a region up or down; the region edges are one track
  with three handles).
  Develop, thumbnails and exports apply it the same way, Reset Light and presets include it, and the XMP
  `ToneCurvePV2012*` / `Parametric*` sidecar keys are read and written.
- **Smart Preview** (ADR-0050). A RAW's editing source (1920 px linear) is stored lossless in the browser at about half
  the old size (8.3–8.7 MB for a 24 MP CR2) and opens in about 80 ms. A RAW opened for the first time shows its camera
  picture at once with the edit panel locked, becomes editable on a half-size decode (about 0.9 s on desktop for a 24 MP
  CR2) and switches to the full-quality decode without a colour jump. On desktop the photos next to the open one are
  prepared in the background. The cache is limited by size (2 GB or 10% of the storage quota) instead of 20 photos, and
  edited photos are kept longest.
- **Full-resolution zoom** (ADR-0051). Zooming past the preview's resolution draws the visible region from the original
  with the same pipeline as the export. On phones only for photos up to 24 MP on devices with 6 GB of memory or more;
  otherwise a "Preview detail" label says the view is the preview.
- **Project menu: Rename project and Switch project.** Every item has an icon; Switch project lists the other recent
  projects.
- **Settings ▸ Storage: Request persistent storage**, shown while the browser has not granted it yet.
- **Phone Library: an Open catalog button** at the start of the sort strip (the edge swipe still works); Escape closes
  the drawer.
- **Detail: AI Denoise and Super-resolution buttons** that open the Enhancement dialog (the context menu keeps its entry).
- **Missing originals are marked.** A photo whose file was moved or deleted outside RONA (for example by sorting it
  again in NATA) keeps its cached thumbnail dimmed with a warning chip, and its name says "original file not found".
  Opening it in Develop says the original was not found and the preview is view-only, instead of "This photo could not
  be opened".

### Changed
- **Shortcut legend only in the desktop layout.** The legend under Library and Develop hides on the phone layout
  (below 1024 px or without a fine pointer), so a narrow desktop window no longer shows keyboard hints.
- **No Close project button in the phone top bar.** Library and Develop on the phone layout drop the `x` button: the
  project menu (project name in Library) already has Close project, and Develop gets there through Back.
- **Suite workflow in Settings > About; no Help button on phones.** The Suite workflow dialog moved from the Help menu to
  Settings > About, beside Copy diagnostic info; the About page is grouped more tidily. The phone layout drops the Help
  (?) button, since everything in it is in Settings; the desktop keeps it.
- **Phone Develop bottom bar in its 14 November look.** Edit · Masks · Presets · Crop sit as one centred group with a
  sliding highlight; while a panel is open the names fade and the buttons shrink to icon squares. The tool sheet has
  no head any more (Undo, Redo and Info stay in the top bar), and the "All tools" grid of tool tiles is gone: the Edit
  tool row is the one way to pick a tool.
- **Phone Edit tool row as before the UI polish pass.** The Light, Color, Effects, … row is back to 40 px tools
  without the edge fade.
- **MCP works with any AI agent.** Settings > MCP and the README speak of "AI agent" instead of one product, and
  "Connect an AI agent" now has an accordion with one section per config format: Claude Code, Claude Desktop, Cursor,
  Windsurf and Gemini CLI share the `mcpServers` JSON, then VS Code (`servers` with `"type": "stdio"`) and Codex CLI
  (TOML). Each section says where to put the config in each agent and has its own copy button, with the port setting
  carried over; there is no separate config block in step 1, and the `mcpServers` section opens by default. The `undo` tool and the code comments no longer name one agent.
- **Faster editing with masks and lens corrections** (ADR-0055). Develop keeps the corrected geometry (lens, crop,
  rotation) and every mask's shape between frames, so moving a colour slider redraws only what it changes; the picture
  is unchanged.
- **Smooth dragging** (ADR-0056). While a slider, colour wheel, curve point, crop or mask handle is dragged, Develop
  draws the photo at half resolution and returns to full resolution on release (24 MP CR2: about 3 → 11 frames per
  second on a software-GL desktop, 45 → 59 on a Mali-G76 phone).
- **Smoother RAW opening** (ADR-0057). Turning a RAW's pixels into its editing source and reading or writing its Smart
  Preview run in a background worker: on a Mali-G76 phone the longest pause while a 24 MP CR2 opens fell from 1.1 s to
  0.35 s, and the full-quality picture arrives sooner (27 → 21 s).
- **Storybook removed.** The component docs are the suite design system's Storybook; RONA's own `.storybook`, its 15 stories and `pnpm storybook` / `test:stories` are gone (a11y stays covered by `e2e/flows/axe.spec.ts`). The one-off restructure codemods in `scripts/` are removed too.

- **Licence.** RONA is licensed under the Apache License 2.0 (`LICENSE`); `NOTICE` lists the copyright and licence of
  the bundled components and run-time npm packages whose licence asks for a notice (BSD, CC-BY, OFL, LGPL, MPL, IJG).
- **Decision records moved out of the repository.** The ADRs (0001–0057) now live in the project's decision
  log; `docs/adr/` is gone and the docs refer to ADRs by number.
- **Feature-based layout** (ADR-0053). `src/modules/` is now `src/features/`; files follow the rulebook names
  (`x.constants.ts`, `x.helpers.ts`, `hooks/useX.ts`, `pages/<Name>Page.tsx`, PascalCase components), and every kind
  folder and component folder has an `index.ts` barrel with named exports. Messages moved from one hand-listed catalogue
  to 43 `locales/{en,id}.ts` parts next to the code that uses them, merged by glob (the 1258 keys are unchanged).
  Routes and modals are found by glob, so a feature folder can be deleted without editing the app
  (`scripts/check-feature-removal.ts`). Tests sit beside their unit (`tests/unit-test/<kind>/`, `tests/integration-test/`,
  `tests/e2e-test/`), the root `tests/` became `src/test/`, and `pnpm test:unit`, `test:integration` and `test:all`
  were added. New lint rules guard it: no `export *`, no deep imports (older ones are in a baseline), file names, file
  length and `locales/` imports. Nothing changes for users except the new per-route error screen below.
- **A crash in one screen no longer takes the app down.** Each route has its own error boundary: an in-place screen
  with "Try again", or "Reload" when a new version's chunk failed to load; the top bar and other screens stay usable.
- **Histogram** fills the top of the right panel edge to edge (128 px tall, no padding or corners), the exposure line
  under it is centred, and its hover zones are equal fifths with only the hovered zone named, so Whites is never cut
  off.
- **Hover previews** (Presets, Profile, History) sit above their list again, with a "Hover … to preview" line while
  idle, instead of floating over the rows.
- **Side panels** reserve the scrollbar's room on both edges, so their content is centred.

- **UI polish pass (design guide).** Dialogs open as bottom sheets on phones (Settings stays a centred dialog), with the
  title left, a 32 px (44 px touch) close button on the title row and the actions in one row. The Develop top bar on
  phones shows only Back and 44 px icons, which no longer overlap. Segmented controls fit narrow panels (the Info Flag
  control), scrolling chip and tab rows fade at the hidden edge, the save indicator no longer moves the buttons beside
  it, and the Library | Develop tabs are centred. Library, Export, Import, Enhance, Settings, Welcome and Develop panels
  got consistent control heights, insets and spacing; the Temp slider uses a logarithmic track; Indonesian now covers
  history entries, built-in smart collections and the Enhance and Save preset dialogs. Right-click on an unselected
  photo selects it first.
- **Exports match Develop** (ADR-0049). Sharpening radius, Clarity, Noise Reduction, Grain and mask refinement are scaled
  to the output size, so a full-resolution export looks like Develop. **Exports of existing photos that use these
  settings change** to match what Develop always showed. Output sharpening stays in output pixels. An export now fits
  the photo's camera look first, and warns when it had to use the embedded preview, the CPU renderer or no camera look.

### Fixed

- **Healing: no stray selector thumb.** The segmented control hides its thumb until a tool is picked, instead of leaving it at
  the left edge.
- **Thumbnails follow every edit** (ADR-0048). Library and filmstrip thumbnails update within a few seconds after a
  slider, undo, paste, sync, preset or AI-agent edit, also when the cell is not on screen and after a project is
  reopened; a failed render is retried instead of leaving the import preview.

## [2.11.0] - 2026-11-29

RONA now shares one project folder with NATA and KALA, and Claude Code can drive it.

### Added

- **Shared catalog** (ADR-0045). A folder project reads and writes `.creative-suite.json`, so ratings, colour labels,
  flags, keywords and collections set in NATA show in RONA and the other way round. An older project (only
  `.rona-db.json`, `.rona.json` or XMP) opens as before and its data is copied into the catalog; the database, sidecars
  and XMP are still written. Files moved outside RONA (for example into NATA's sort folders) are found again by their
  fingerprint and keep their rating; when several files look the same, a dialog asks which one it is. A catalog from a
  newer version or one that cannot be read is shown but never overwritten. The Info panel's Catalog group has stars,
  colour swatches and a None/Picked/Rejected control (label, flag icons and swatches as in the design system), and
  thumbnails show their marks as chips. A read-only reader for the NATA, RONA and KALA project databases
  (`readProjectDb`) exists, without UI.
- **Staying in step.** RONA follows other apps while open: when the window becomes visible again the catalog is read and
  synced, with one toast "Catalog updated by {app}"; a project database changed outside RONA reloads in place (or asks
  Reload or Keep mine when there are unsaved changes). A damaged catalog shows a banner with "Restore from backup" or
  "Start a new catalog" (the damaged file is kept as `.creative-suite.corrupt-<time>.json`). OPFS projects keep a
  catalog in their own folder. Unknown keys and newer schemas survive a rewrite (tested).
- **File source** (E3-5). An export written inside the project folder gets a catalog entry whose `source` links back to
  the original (path, fingerprint, app) and starts with the original's marks; the info panel shows a "From" row.
- **Folders.** Dropping one folder on Welcome opens it as a project folder like Open folder; files above the catalog
  limit are reported in one toast instead of being cut silently; the folder scan yields every 200 entries (e2e opens
  2,000 files).
- **Claude Code** (opt-in, desktop; ADR-0047). A local MCP server (`mcp/server.ts`, stdio) and the open tab talk over a
  WebSocket on `127.0.0.1`: tools to list and mark photos, list and apply presets, set adjustments (clamped), reset
  edits and undo, and export (next to the original or into a folder in the project, with the catalog `source` link); the
  resource `rona://project`; the prompt "Cull and export picks". Edits use the app's own actions, so history and undo
  apply. Resetting edits and replacing a file ask the person through MCP elicitation (no support, decline or cancel =
  `DENIED`); every call is logged to `.rona-mcp-log.jsonl`. Without a tab the server reads a project folder and writes
  marks to the shared catalog. Settings gets an MCP section (switch, status, port) whose copyable config is always
  `npx -y <RONA address>/mcp`: `pnpm build` packs the server as `dist/mcp`, and `pnpm dev` serves the same package at
  `/mcp`, so the config never points into the repo. The section, the connect toasts, the Suite workflow step and
  the history labels of MCP edits say "AI agent", not a product name, since any agent that supports MCP can connect.
  README "Using with an AI agent (MCP)".
- **Help > Suite workflow**: a dialog with the four steps (NATA, RONA, KALA, Claude Code), English and Indonesian, loaded
  on demand.
- A contract test opens the shared suite fixture folder through the catalog path and matches its `expect.json`;
  WebKit/iOS limits are documented in README "Browser support".

### Changed

- The NATA / RONA / KALA switch is gone from the top bar (design system TopBar).
- Tooling is TypeScript only (check scripts, oxlint plugin and rules, the pre-paint theme script), linting moved from
  ESLint to oxlint, and every dependency is on its latest version, including TypeScript 7, Vite 8.4, Vitest 5, React
  19.3 and Playwright 1.65. `pnpm audit` is clean.
- Bundle: the initial JS of Welcome went from 279,990 to 231,905 B gzip (the catalog pipeline, export engine and
  ambiguity dialog load on demand) and EXIF reading uses exifreader's composable build (48,818 to 33,857 B). Budgets
  are in ADR-0046. Dead code from a `knip` pass was removed.

### Fixed

- Catalog and collections. A fresh project opened in a folder that already has a catalog no longer overwrites it with
  default ratings. Opening a folder NATA had sorted no longer empties its sort-folder collections: syncs run one at a
  time, an outdated copy is left for the next sync, and a collection is merged three ways against its last synced state,
  so another app's changes are taken, RONA's are sent and members not yet imported are never dropped. A collection
  another app deleted is no longer pushed back (and leaves at the next sync); a collection created during a sync is not
  marked synced early; a photo added to a collection gets its catalog entry; members in files imported right after
  opening a folder are mapped; reopening a recent project re-links moved files and imports the new ones.
- Renaming a collection from its row menu works on phones.
- **i18n:** after switching the language, screens that were already open stayed in the old one (the React Compiler kept
  `useT`'s function stable); they now re-render in place.
- The cross-browser smoke test opens Settings on its Appearance tab (Settings opens on About).

### Security

- Audit 2026-11-29 (docs/Security.md section 14). The bridge tab drops frames over 8 MiB or not text and answers `BUSY`
  beyond 20 waiting calls; the export `folder` param refuses empty path segments; export file names never carry a path,
  whatever the project database holds. One accepted low risk: no pairing code for the local bridge port.

## [2.10.0] - 2026-10-24

The product is now called RONA, with a new logo and Ember as its colour: a soft-cornered frame, the
original photo, with an ember light on its corner, the edit.

### Changed

- **The product is now called RONA** (it was LUMEN): the interface in English and Indonesian, the page title, the install
  name, the logo's lettering, the documentation, the file and package names. **Projects, sidecars and settings saved
  under the old name are not read** (ADR-0034): a folder project's `.lumen-db.json` and `.lumen.json` sidecars would need
  to be renamed to `.rona-db.json` and `.rona.json` by hand; saved preferences, recent projects and caches start empty;
  your photos are untouched.
- **A new logo** (ADR-0035): a soft-cornered frame, the original photo, with an ember light on its corner, the edit.
  It comes with a new wordmark, a soft lowercase "rona" whose round ends match the frame's soft corners (ADR-0036),
  a new app icon, favicon and install icons, and a sharper small version for tabs and the top bar.
- **Ember is the default accent colour**, so buttons, selection and focus follow the brand. Blue, violet, emerald and
  rose are still in Settings ▸ Appearance.
- Internal: declarations moved into their kind files and import cycles broken; every guard passes again. No change
  to what you see or to saved data.

## [2.9.0] - 2026-10-22

RAWs keep the look of the camera's own JPEG, and the app is lighter: a RAW opens at once on its camera preview and is
decoded only when you open it, geometry no longer leaves black corners, and the camera look survives every reset,
preset, sync, undo and Before / After.

### Added

- Snapshots preview on hover or keyboard focus in the Snapshots list, rendered from the snapshot's own settings and
  masks. On a phone, Presets > History now lists the snapshots too: create one, restore or delete it (the buttons are
  always visible on touch), and tap its name to preview it.
- Diagnostics (Help > Copy diagnostics) now say which GPU the numbers come from, and mark a software rasteriser, plus CPU
  cores and memory. The perf files record the same (`meta.gpuRenderer`, `meta.softwareGL`) and `pnpm check:perf` warns on
  a software-rendered run. A real-device measurement checklist is in `docs/Real-Device-Perf-Checklist.md`.

### Changed

- Lighter on the device: an import no longer decodes every RAW in the background. The Library and the filmstrip show the
  camera's JPEG, and a RAW is decoded when you open it (editable at once on the JPEG meanwhile). At most 20 RAWs per
  project keep their decoded data on disk (about 17 MB each), the most recently used; a project from before this frees
  the rest when it is opened. RAWs imported with edits (a sidecar) are still prepared in the background (ADR-0033).
- A RAW keeps the look of its camera's own JPEG: after import, in the background, each RAW's default profile is fitted to
  the camera preview (its tone from the preview's histogram, its colour from the picture), so the Library thumbnail, Develop
  and the export all show the camera's look, and the profile reads "RONA Color · matched to camera". A photo the camera shot
  in black and white opens in black and white (one Undo step back to colour). The match itself is not an edit and is not
  copied by presets or sync. It is close to the camera, not identical: sharpening and local contrast are not colour
  (ADR-0032). Photos imported before this get their camera look as their thumbnails are shown.
- Help > Copy diagnostics now lists how long each import stage took this session (decode, EXIF, thumbnails, the copy of
  the original…: count, mean and slowest, never a file name), so a slow import on a real device can be read stage by stage.
- A RAW opened for the first time can be edited at once: Develop shows and edits the preview import stored, then swaps in
  the real decode when it lands, keeping every edit. A note says so while the preview is up, and White Balance reads
  as approximate until then. The full decode is unchanged and so is export (ADR-0031).
- Geometry (Rotate, Vertical/Horizontal, a crop's straighten angle) now zooms in just enough to leave no black corners,
  in the preview, thumbnails and export alike. "Constrain to image" in Crop turns it off.
- "Don't import suspected duplicates" also skips a photo whose perceptual hash differs by at most 2 bits from one already
  in the catalog (re-encodes, resizes, the camera's JPEG against the file's own copy). It cannot tell a near-identical
  burst frame from its neighbour, so those may be skipped too.
- The background warm-up waits while the tab is hidden, and imports go one photo at a time with no optional warm-up on
  Data Saver or a low battery that is not charging.

### Fixed

- A RAW's camera look is now used everywhere: Before / After (and holding the photo on a phone) showed "before" in the
  bundled profile; Auto, Auto WB, AI masks and Upright analysed the bundled look, and AI Enhance baked it into its result;
  a snapshot saved before the match previewed without it; an export or a Develop view without float textures (or without
  a GPU) lost it (ADR-0032).
- On a phone, every chip in Develop's sheet has the same size: the action chips (Color's Grading · Color Mix · B&W · Auto WB,
  Healing's Heal · Clone · Red Eye, Geometry's Upright, AI Enhance's options) were taller and larger-type than the
  section chips next to them.
- Reset (Light or All), Undo, a restored snapshot, a preset, Auto or a Sync/Paste no longer drop a RAW's camera look: it
  used to fall back to the bundled profile and look dark, and never got the camera look back. Photos that already lost it
  get it back once, the next time they are opened or shown (ADR-0032).
- A LUT re-imported under the same file name with different content now refreshes the thumbnails of the photos that use
  it; before, the grid kept showing the old look.

## [2.8.0] - 2026-10-22

A feedback, motion and mobile pass: failures are no longer silent, screens, tabs and tools move smoothly, focus rings are
never cut off, Settings gains a Changelog, and Develop on a phone is denser with a histogram on the photo.

### Fixed

- Opening a panel on mobile Develop no longer grows past its final height and then snaps shorter.
- A photo imported and then reloaded within a second is no longer lost: photos added to the project are saved at once,
  and the project is also saved when the tab is hidden or closed.
- Switching Develop's Navigator tabs (and the right panel's tools) no longer flashes a scrollbar.
- On Library <-> Develop the navbar and the side panels stay put and cross-fade instead of sliding with the page, and
  the navbar's Develop actions fade in instead of popping in.
- Focus rings are no longer cut off or covered: the Settings menu, accordions, tab panels, list rows, filmstrip and
  mobile toolbars keep the whole 4 px ring (an automated check now audits every screen).
- Touch devices no longer see "Drag & drop" wording or a dashed drop box in Import.
- Moving to another photo in Develop no longer shows the image stretched for a moment.
- A missing or invalid watermark opacity (old or imported presets) no longer exports fully solid; the text and its
  shadow carry the opacity in their colours.

### Added

- **Mobile Develop, denser and smoother**: the bottom bar's buttons become compact squares while a panel is open, the
  Light/Color/… buttons have room between icon and name, a highlight slides between the chosen tools, content comes in
  from the side the tool sits on, and the controls inside the panels (sliders, inputs, switches, chips) are smaller
  without dropping below a comfortable touch size. The histogram sits on a translucent black plate.
- **Mobile Develop saves space**: with a panel open, the bottom bar (Edit, Masks, Presets, Crop) shows icons only, the
  Light/Color/… row and the sliders panel are shorter (the stack is about 50 px lower on a 390 × 844 phone), and the
  whole Light … Profile row fits without scrolling.
- **Mobile histogram on the photo**: a small, transparent histogram at the top-left of the photo; switch it on or off
  in the Info dialog (Show histogram on the photo). It never takes touches, so pinch and pan still reach the photo.
- **Drop photos on Welcome**: dragging photos or folders onto the Welcome screen starts a new project ("My Photos")
  with them (mouse devices only).
- **Library ▸ Filters**: the title lines up with the other sections, and "Reset filters" is now an icon beside it that
  shows only while a filter is on.
- **Side panels animate in** on Library <-> Develop: their blocks rise in one after another.
- **Settings ▸ Changelog**: this file as a scrolling timeline, newest first, with colour-coded Added/Changed/Fixed
  groups. Only the releases near the view are drawn, so it stays light however long the history grows.
- **Develop tabs and tools glide**: the Navigator tabs (Info, History, Sets, Snapshots) and the right panel's tools
  (Edit, Crop, Masking, Presets) slide a highlight to the selected one, and their content rises in.
- **Settings ▸ Appearance ▸ Reduce motion**: a switch (off by default) that turns animations and smooth scrolling off.
  It adds to your device's reduced-motion setting and never overrides it.
- **Undo for Remove from catalog**: the toast has an Undo (8 s) and Ctrl/Cmd+Z in Library brings the photos back at the
  same places, with their edits and collection positions. Deleting from disk is still final.
- **Retry failed exports**: a partial failure's toast (it now stays until dismissed) and the mobile export sheet offer
  *Retry failed*, which re-exports only those photos and keeps their numbering so finished files are not overwritten.
- **Screen changes animate** (Welcome → Library → Develop, and Back) as one transition, with the grid thumbnail
  growing into the Develop photo, where the browser supports View Transitions.
- **The grid animates changes**: sorting, filtering, removing and Undo glide, fade in and fade out cells.
- **Quick actions are confirmed** in a small pill: rating, flag, colour label, undo/redo, apply preset, copy/paste edit.
- **Loading is visible**: skeletons while a panel's code loads, a spinner when the first Export/Settings click is
  slow, a visible shimmer, a placeholder for the Develop navbar buttons, the histogram and Recent projects.
- **Faster first clicks**: Library, Develop, dialogs and panels load ahead (when idle, or when you hover or focus the
  button that leads to them; not on Data Saver or low-end devices).
- **A failed background job stays visible.** Enhance, subject detection and the like used to disappear from the activity
  panel when they failed; they now stay as an alert with the reason until you dismiss them.
- **Retry for a Develop photo that cannot be opened**, and **Retry** on the "changes could not be saved" banner.
- **Reset filters** in the empty grid ("No photos match"), and the number of photos left after a filter or search is
  announced to screen readers.
- **Leaving the page asks first** while a save is pending or failed, or while an import, export or enhance is running.
- **Uncaught errors are reported**: logged for *Copy diagnostics* and shown as a toast (at most one every 5 s; cancelled
  work is ignored).
- **A screen change is announced**: the tab title names the screen, and keyboard focus moves into it.
- `Button` has a `loading` prop (spinner, `aria-busy`, no duplicate clicks); Export can no longer be started twice while
  it asks for a folder.

### Changed

- **Settings**: General and Shortcuts are gone. Settings opens on **About** (first in the list), which now also shows
  the project (name, storage mode, photo count); **Language** moved to Appearance; the single-key shortcuts switch
  moved to the Keyboard Shortcuts dialog.
- The Library <-> Develop transition slides again, with the grid thumbnail growing into the photo, and no longer flashes
  blank and fades in a second time once it ends (the new screen's own enter animation restarted after the transition).
  It only runs once the next screen is loaded.
- Buttons, toggles, tabs, select boxes, checkboxes, grid cells and list rows react when pressed.
- Page enter is a visible 240 ms rise instead of a barely visible 160 ms fade; side panels slide in; single-step
  scrolling in the grid, filmstrip and panels glides.
- Toasts are announced through always-mounted live regions (errors assertively), pause while hovered or focused, show an
  identical message once, and have a larger dismiss button. Touch targets of the activity card are 44 px on touch.
- Dialogs, popovers, selects and tooltips animate out; every animation uses the motion tokens; smooth scrolling honours
  reduced motion; photo thumbnails fade in once decoded.
- The error screen says your edits are saved only when they are; a modal that fails to load is toasted instead of taking
  the whole app down, and a lazy chunk that failed to load offers only *Reload*.
- Job labels (deleting, enhancing, applying sync, detecting subject, cancelling) are translated; the grid keeps one scroll
  position per collection.

## [2.7.0] - 2026-09-30

Open folder no longer wipes a project you moved between devices, importing RAWs is several times faster with every
step shown, Develop opens and pages through photos much faster, and previews finally look like the photo in Develop.

### Added

- **An activity card shows what an import is doing, step by step.** On every screen size (it used to be a single line on
  the desktop status bar, truncated on a phone), one card per running job lists its steps — *Importing photos*, then
  *Preparing photos for editing* — with a progress bar, the photo being read, an explanation of what the step is for and
  how long is left, and a cancel. When the preparation waits because you are editing or another job runs, it says so.
  Rebuilding the previews of a project moved from another device uses the same card.

### Fixed

- **Opening a folder that already has a RONA project no longer wipes it.** Copying a project folder to another
  device and using Open folder used to replace `.rona-db.json` with an empty project, losing every edit, history entry,
  preset and setting. The database is now loaded as it is and only reconciled with the files (kept if a file is gone,
  imported if it is new), a one-time `.rona-db.foreign.bak` copy is kept, and an unreadable database is never
  overwritten. A summary shows how many photos were restored, new and missing.
- **A project opened from a moved folder no longer shows empty tiles.** Thumbnails and previews live in the browser, not in
  the folder, so a project brought from another device had photos and edits but blank tiles (and every RAW opened slowly).
  RONA now rebuilds the missing thumbnails and previews from the originals right after opening the folder or a recent
  project (progress and a cancel are in the status bar), then prepares the RAWs in the background. A tile also no longer goes
  blank while its thumbnail is being refreshed. Photos that carry edits are prepared first, so they show their edited look
  within seconds instead of the unedited camera JPEG.
- **Paging through photos with the arrow keys no longer gets stuck on photos that are not cached yet.** Background
  preparation of the next photos can no longer make the one you are looking at wait: what you open goes first, background
  decodes are stopped when you open something, and decodes for photos you already passed are dropped.
- **Previews now look like the photo in Develop.** The History hover preview and the Develop ▸ Profile previews (hovering a
  profile on desktop, the Profile strip on a phone) were rendered from a copy of the RAW that already had the default
  profile baked in, so every profile looked the same and tone edits were off. They now start from the same source as
  Develop, with the photo's current edits, profile and Amount; the Profile previews show the current photo with only that
  profile swapped, hovering never adds a history step, and a preview the pointer has moved past is dropped instead of
  queued. A photo that was AI-enhanced now also refreshes its thumbnail.

### Changed

- **Importing RAW photos is several times faster and the first photos show at once.** A Canon RAW's full-size embedded
  preview is now used (it was skipped, so every file went through a demosaic), photos are processed two at a time on
  desktop-class devices, and they reach the Library in growing batches instead of after the first 8. On 12 CR2 the
  first photo appears in 0.9 s instead of 20 s and the import takes 3.9 s instead of 20 s, with no main-thread long
  tasks. The status bar shows how many are done and the time left, with a cancel (✕) that keeps what was added; the
  dialog closes as soon as the import starts.
- **Opening a RAW in Develop no longer waits on things the GPU does not need, and paging through photos is much faster.**
  A photo whose editing source is cached opens straight from it: the centred spinner over the visible photo is replaced
  by a small note at the top edge, and the sliders work at once while the 8-bit copy used by the CPU fallback and the
  8-bit tools finishes in the background. The next and previous photos are read ahead, so moving to the next photo takes
  about 0.6 s instead of 3.9 s (6× faster on desktop, 8× on the low-end profile); a decode still queued for a photo you
  have already left is dropped. The picture, the saved settings and the export are unchanged.
- After an import, on capable devices, RONA quietly prepares each RAW's editing source while idle, so Library
  thumbnails settle onto the Develop look and Develop opens sooner.

## [2.6.0] - 2026-09-28

Folder exports that work again, in-app confirmations instead of the browser's boxes, tooltips on every icon button,
and an Import button you can find.

### Added

- **Import Photos** is a labelled button next to Export in Library on desktop, instead of only in the project menu.
- **Security policy** at `/security` (English and Indonesian) and `/.well-known/security.txt`, with the reporting
  contact.
- **Every icon button has a tooltip** (help, export, filmstrip, view toggles, before/after, slider resets, panel and
  list actions), in the app's style instead of the browser's.

### Changed

- **Confirmations are in-app dialogs.** Deleting a project, photos, presets, snapshots, collections, keyword sets or
  LUTs, clearing masks and resetting edits ask in a RONA dialog instead of the browser's own box, and naming a
  snapshot, keyword set or export preset uses an in-app field. Browser permission prompts stay the browser's.
- **Output sharpening** always starts at None when the export dialog opens; a preset still sets its own value.
- **Open folder** is hidden in browsers that can't open a folder (Safari, Firefox, phones and tablets) instead of
  showing a button that does nothing.
- **New project** asks the browser to keep its storage permanently, so a browser-storage project is not deleted when
  the disk runs low; remove a project yourself from Recent projects.
- Copy diagnostics now says why an export failed (for example `write NotAllowedError`) instead of only "failed".

### Fixed

- **Export to a folder failed** ("The file could not be written") when the folder chosen in an earlier session needed
  its permission again. Export now asks for access from the Export click, opens the folder picker when access is
  refused, and keeps the dialog open if you cancel. The same check covers Same as source.
- **The watermark preview stayed empty** in the installed app, and the console showed Content Security Policy errors:
  the preview no longer fetches the photo's thumbnail, it decodes it as an image.

## [2.5.0] - 2026-09-28

Exports no longer crash phones and tablets: every photo is rendered in tiles and written by streaming encoders, at
full resolution, on every device. The export dialog is redesigned so it explains itself.

### Fixed

- **Export on Android and iOS.** Large photos (e.g. a 48 MP DNG) crashed the tab while exporting, because the whole
  image was held in memory several times over. Export now renders tile by tile and band by band in the background
  worker and streams the file to storage; memory no longer grows with the photo's size. WebGPU also asks the device
  for its real limits instead of the defaults.
- The Develop crop toolbar covered part of the zoom controls on desktop.
- The export dialog scrolled sideways on a 320 px wide screen.

### Added

- **Share / Save on phones and tablets.** A batch exports one photo after another; each finished photo waits in the
  export sheet with its own **Share** button (Save Image to Photos on iPhone), and **Share next** walks through them.
  Photos that fail are listed with the reason, and the rest of the batch carries on. The screen stays awake while
  exporting, and an export interrupted by a reload can be resumed.
- **Copy diagnostics** now includes what each recent export did (steps, time, memory estimate, graphics backend), and a
  reload during an export says so once.
- **Watermark editor.** Edit opens a second view inside the export dialog: a live preview on your photo, nine dots
  (top/middle/bottom × left/centre/right) to place the watermark, then text or logo, opacity and size. Back returns
  to the settings.
- **Docker.** `docker compose up -d --build` serves the production build on nginx with the production headers; a
  development profile adds the dev server, a tools image, the WASM toolchains and SonarQube.
- `pnpm sonar` starts SonarQube, runs coverage and scans the code.

### Changed

- **The export dialog explains itself.** Settings are grouped into labelled sections with a one-line hint each
  (File, Size, Output sharpening, Metadata, Watermark, Save to, File name). Presets are a dropdown in the header, Save
  to and Format are buttons instead of lists, the output size is shown, file name tokens are inserted with a tap, and
  the summary sits next to the Export button in a footer that stays in view.
- **Metadata.** Copyright is always written. **Camera info** and **Location (GPS)** are two separate switches, so
  location can be kept without camera details. A preset saved with "None" now exports copyright.
- **Resolution** is no longer asked: each file keeps its source PPI, or 240 when it has none.
- **Output sharpening** defaults to None.
- On phones and tablets, exports are 8-bit and PNG isn't offered; a saved preset asking for PNG or 16-bit exports as
  JPEG at quality 100 (8-bit) with a note, and the preset itself is unchanged.
- JPEG files are written by libjpeg-turbo in the app (same quality scale as before; files may be up to ~20 % larger at
  the same visual quality). 8-bit TIFF is written as RGB without the always-opaque alpha channel.
- Error toasts stay until you dismiss them, so they can be read and reported on a phone.
- Internal: SonarQube reports zero issues (573 fixed); no change in behaviour.

## [2.4.0] - 2026-09-26

A desktop sidebar in the same order as the phone, a Profile tool with previews, and touch sliders that follow your
finger.

### Added

- **Profile tool.** The camera profile (RONA Color, RONA Neutral, Linear) and its Amount moved out of Light into
  their own place. On phones and tablets it is **Edit ▸ Profile**, next to Healing: a filmstrip of your photo rendered
  with each profile, tap to apply. On desktop it is the **Profile** section: hover a profile to preview it on your photo,
  click to apply. Each change is still one undo step. Photos that are not RAW get a short note instead.
- **Scroll wheel on sliders**: click or Tab to a slider, then scroll to change it (Shift for bigger steps). Sliders you
  haven't clicked let the panel scroll as before.
- `pnpm dev` and `pnpm preview` can be opened from a phone on the same network (the address is printed as "Network").

### Changed

- **Desktop sidebar follows the phone's order.** The edit sections are Light · Color · Effects · Detail · Optics ·
  Healing · Profile, and the tool row is Edit · Crop & Straighten · Masking · Presets.
  - Healing is now a section instead of a tool button.
  - Geometry moved into Crop, as a section you can open.
  - LUTs moved from Color to a section under the Presets list.
  - Crop, Masking and Presets no longer have a Back button (the Edit button in the tool row goes back), and Crop's
    reset sits in its header.
  - A mask's sliders on desktop are grouped as Light · Color · Effects · Shape chips, like on phones.
- **Touch sliders** move relative to where your finger started, so the handle no longer jumps under your finger, and
  the panel no longer scrolls while you drag a slider.

### Fixed

- **Touch sliders stopped after the first move.** Dragging a slider on a phone changed the value once and then
  froze until you lifted your finger. Tapping to reach a value no longer feels jumpy.
- **Mask overlay on phones**: the red mask overlay now hides while you drag a mask slider, so you can see the
  adjustment, and comes back when you let go (desktop already did this).
- **A color preset after B&W Punch stayed black and white.** Warm Sunset, Cool Fade, Vivid Pop and Matte Film now
  turn B&W off.

## [2.3.0] - 2026-09-26

RAWs that look like the camera's own JPEG, a refresh that keeps your place, and batch sync you can see and undo.

### Added

- **Sync shows its result right away.** After Sync Settings, Paste Settings or Match Total Exposures, every target
  photo's Library and filmstrip thumbnail updates at once, including photos scrolled out of view and RAWs never opened
  in Develop. Each thumbnail shows a status badge (waiting, applying, synced, or failed) and the status bar shows
  overall progress.
- **Undo a sync.** A toast after syncing has an **Undo** button, and Ctrl/Cmd+Z in Library does the same: every target
  photo goes back to its settings and history from before the sync. Each synced photo also gets its own history entry
  ("Sync Settings from …"), so undo in Develop steps back over exactly the sync.
- **RAW photos open close to the camera's own look** (RAW Process Version 2, ADR-0022). They are no longer dark and
  bluish: RAWs are decoded to linear 16-bit data and rendered with the camera's colour matrix and a baseline exposure,
  and Develop keeps full float precision and highlight headroom. The White Balance panel shows the photo's real
  as-shot temperature and tint, and Info shows the RAW working colour space instead of "Uncalibrated". Existing RAWs
  re-render once on their next open.
- **Camera profiles for RAW** (ADR-0023). RAWs now open with **RONA Color**, a tone curve and look fitted to the
  camera's own JPEG rendering, so they look vivid and bright with soft highlights. Choose **RONA Neutral** for a
  flatter start or **Linear** for untouched data, and set how strong the profile is with **Amount** (0–200). The
  selector sits at the top of the Light panel; every change is one undo step and is saved to XMP as
  `crs:CameraProfile`.
- **RAW editing in linear light** (ADR-0024). On RAWs, Highlights, Shadows, Whites, Blacks and Contrast now work on
  the full-range data before the profile, so Highlights −100 brings back skies and bright walls instead of greying
  them. At 0 the photo looks exactly as it opened.
- **RAWs open instantly**: Develop shows the photo's thumbnail right away and fades to the full-quality render when it
  is ready. Library thumbnails of edited RAWs now match Develop exactly.
- **One global RAW standard for every camera** (ADR-0025): RONA Color is anchored on middle grey and tuned on
  Canon, Nikon, Sony and Panasonic files alike, and each camera maker has its own baseline exposure, so RAWs from
  those makers open at the brightness of the camera's own JPEG. The Light sliders and **Auto** move a RAW the same
  way they move a JPEG. Fujifilm, Olympus, Pentax, Samsung and Ricoh now have measured baselines too.
- **Samsung `.srw` and Leica `.raw` files** can be imported.
- **Tests for RAW rendering**: an end-to-end RAW journey (import → profile → edit → export), a WebGL2/WebGPU/CPU
  parity check on the RAW golden cases, and fuzz tests for every reader of RAW colour data and RAW sidecar values.
- **Refreshing the page reopens the same project and photo** instead of going back to Welcome. A project
  kept in a folder on your computer asks you to click **Allow access and resume** when the browser needs your
  permission again. An address for a project that no longer exists goes to Welcome with a notice.

### Changed

- **Develop on desktop**: the tool buttons (Edit, Crop & Straighten, Healing, Masking, Presets) moved from the left rail
  to a centred row in the right panel, between the histogram and the edit sections. The left panel's tabs are now
  Info, History, Sets, Snapshots, and Info opens by default.
- The top bar shows the RONA logo and the project name, without the "Rona" wordmark.
- Page addresses are now `/welcome`, `/p/<project>/library` and `/p/<project>/develop/<photo>`. Old `#/…`
  bookmarks still open Welcome.
- Internal: the source is reorganised into `app`, `modules` (one per page), `core` and `shared`, with import
  rules enforced by lint (ADR-0020). Saved preferences, projects and sidecars are unchanged.
- Internal: one kind of code per file (constants, types, helpers, hooks, services, stores) and pages that only
  compose components; each page module registers its own routes, and state only one screen uses lives in that
  screen (ADR-0021). No change to what you see or to saved data.

### Fixed

- Library thumbnails did not change after a sync until each photo was opened in Develop.
- Undo in Develop on a synced photo also removed the edit made before the sync.
- Sliders in the right panel: the handle was cut off at either end, and a slider could keep following the mouse
  after the button was released.
- **Light theme on phones**: the icons of the floating Develop navbar are crisp again. Their legibility outline is now
  white around the dark icons (a black one made them look thick and blurred); the dark theme is unchanged.
- The Develop viewer's screen-reader description no longer says "No edits" for an edited photo after a reload: it
  counts the adjusted panels and masks from the saved settings instead of this session's history.
- Dev tooling: screenshot baselines re-recorded for the 2.2.0 mobile layout (they no longer ignore a stray text
  selection); stale end-to-end checks (the removed density setting, the phone Help menu) and a coverage
  baseline that no longer matched the code.

## [2.2.0] - 2026-09-25

Mobile Develop that explains itself: AI Denoise and Super-Resolution on phones, a LUT gallery,
and Healing, Crop and Geometry that work without instructions.

### Added

- **AI Denoise and Super-Resolution on phones and tablets**: a new AI chip in Detail runs them on the
  open RAW photo (saved as a new copy by default, or replacing the original), with progress in the
  top bar. Other photos get a short explanation that the tools work on RAW files only.
- **LUT gallery**: on phones and tablets LUTs moved to Presets ▸ LUT, shown as a filmstrip of the
  photo rendered with each imported LUT. Imported LUTs are saved with the project.

### Changed

- **Healing on mobile** opens ready to use: Heal is armed, a hint on the photo says what to tap,
  Red Eye hides Feather, and placed spots show as a count with Undo last and Clear all.
- **Geometry on mobile**: Off · Auto · Level · Guided chips with the reset beside
  them, the sliders in the usual order, and Guided hides the panel while you draw.
- **Crop on mobile**: Constrain to image, Enable crop and reset share one row.
- Mobile panels no longer show instruction captions.

### Fixed

- Switching between a panel's chips kept the previous scroll position.
- Opening a panel no longer shrinks the photo; it only slides up, and zoom changes with a pinch only.

## [2.1.1] - 2026-09-24

A mobile and tablet polish release: a full-screen Develop, and RAW, iPhone DNG
and HEIC photos that import on phones and in every browser.

### Added

- **Import button** in the mobile Library bar, next to Export.
- **Color ▸ Grading and Color Mix** on mobile: HSL and Color Grading now live inside Color as
  sub-views with a Done button. Grading shows one large wheel per zone (Shadows,
  Midtones, Highlights) with Hue, Saturation, Luminance, Blending and Balance sliders.
- **HEIC in every browser**: iPhone HEIC photos now import and edit in Chrome, Android and
  Firefox too, not only in Safari. The decoder loads only when a HEIC file is imported.

### Changed

- **Full-screen mobile Develop**: the photo fills the screen; the top bar is transparent (no border
  line, outlined icons, icon-only Export) and the panel, tool row and bottom bar float over the
  photo as one frosted, matte glass stack, dark enough to stay readable over a bright photo. Opening a panel slides the photo up so it stays in view,
  and closing it slides the photo back to the centre.
- **Compact panels**: a shorter panel (26% of the screen) with ~52 px slider rows and the same
  touch targets; every panel keeps its reset (and LUT's Import) on its chip row; Healing's tools
  are chips; Color's top row is Grading · Color Mix · B&W · Auto WB.
- **Edit tool order** is Light, Color, Effects, Detail, Optics, Healing, LUT.
- **Masks on mobile**: a selected mask's options are grouped as Light · Color · Effects · Shape
  chips instead of one long list.
- Develop loads faster: the Presets panel and the Sync Settings dialog load the first time they
  are opened.
- The Welcome page's help menu no longer offers Keyboard Shortcuts on phones and touch tablets.
- **Desktop install**: the top bar now doubles as the window's title bar (Window Controls
  Overlay), staying clear of the window buttons and draggable like a title bar.

### Fixed

- RAW import could hang forever on phones: LibRaw's WASM worker died silently (no shared memory or
  out of memory) and nothing noticed. The decoder now detects this, times out, and falls back to
  the camera's embedded JPEG preview, so RAW files import and open instead of stalling.
- The mobile Library sort select sat outside its toolbar strip with a mismatched border.
- iPhone DNGs never finished importing (and flooded the console with "Corrupt JPEG data"): LibRaw
  tried to decode the file's only embedded image, a small lossless semantic mask, as a preview.
  The preview is now read only when the file declares a real JPEG preview, so these files decode
  directly and import in under a second.
- On an iPhone/iPad home-screen install the top bar sat under the status bar and couldn't be
  tapped; the top bar, Welcome page and catalog drawer now start below it, with a little extra room.
- The iPhone home-screen app left an empty strip at the bottom and pushed the whole interface up;
  it now fills the screen.
- An available update could show its "Update now" notice twice.
- The web app manifest no longer lists an SVG icon that Chrome's DevTools reported as failing to
  load; the PNG and maskable icons cover every size.

### Security

- **Trusted Types default policy**: same-origin script URLs, XMP parsing and the WASM glue's code
  generation are allowed by sink; anything else is still reported. Safari no longer fills the
  console with Trusted Types reports, and the report-only header is now sent on the page only, not
  on worker scripts.

## [2.0.0] - 2026-09-24

A ground-up revamp: new identity and UI kit, a feature-based architecture, English and Indonesian
localisation, WCAG 2.2 AA accessibility, and a security hardening pass — delivered incrementally
on the live product, with zero data loss for existing projects. See `docs/revamp/` for the full
requirements, design and process record behind this release.

### Added

- **New visual identity** ("Calm Light") and a UI kit built on shadcn + Base UI, replacing the
  previous design system and every Radix-based component.
- **Indonesian localisation** (`id`) alongside English, with a reviewed glossary and full
  interface coverage; the interface language can be switched at any time.
- **XMP read-back**: camera-raw `.xmp` and `.rona.json` sidecars are now read on import (not just
  written), with a checkbox to opt out and one "Imported from XMP" history entry so Undo returns
  to the untouched photo.
- **Copy diagnostics**: a "?" menu (Shortcuts, Copy diagnostics, About) in the same place on every
  screen. Diagnostics is an allow-listed, sanitised text bundle (version, browser, GPU backend,
  storage estimate, non-default preferences, recent errors) shown for review before an explicit
  copy — nothing is collected or sent automatically.
- **Export privacy controls**: exporting with metadata now defaults to omitting GPS location, with
  an explicit warning before including it for a batch that has it; "Copyright only" strips camera,
  exposure and GPS.
- **AI model integrity**: every bundled AI model's version, size and SHA-256 are tracked in a
  manifest; a model is verified against it before use and rejected (falling back to the built-in
  heuristic where one exists) if its bytes don't match.
- **In-repo virtualised grid and filmstrip** — stress-tested with a 10,000-image catalog.
- **Storybook** for the UI kit's shared components, and a screenshot-baseline suite across
  breakpoints, themes and languages.
- **CycloneDX SBOM** and `pnpm audit` in CI; a secret-scanning pass on every push and pull request.
- **Trusted Types report-only trial** — a security header collects potential Trusted Types
  violations for review without enforcing anything yet, together with a documented finding that
  neither the RAW decoder nor the AI runtime trips it.
- **Post-deploy verification**: after every deploy, an automated check confirms the live site's
  security headers, cross-origin isolation, and AI model files match what was built, plus a real
  RAW-file smoke test against the deployed URL.
- **CONTRIBUTING.md**: a from-scratch contributor guide (structure, adding a feature, adding a UI
  component, updating an AI model, and a "gotchas" section of real pitfalls).
- **Mobile and tablet Develop**: a bottom bar (Edit · Masks · Presets · Crop) with an
  Edit tool row above it; a headerless panel that the active tool or tab toggles; sections as chips
  (Effects, Detail, Optics, Crop · Geometry, Presets · History) instead of long scrolls; touch-first
  tablets get the same layout.
- **Mobile Library**: sort by import/creation/modified date or file name, Select mode, long-press
  multi-select with Remove / Copy Edit / Paste Edit, and a single tap to open Develop.
- **Mobile presets gallery**: each preset shown as the current photo rendered with it, filtered by
  folder chips; tap to apply, long-press to delete a user preset.
- **PWA update and offline notices**: an _Update now_ toast when a new version is on the server
  (checked hourly, on reconnect and when you return to the tab), a confirmation after updating,
  "Ready to work offline" on first install, and offline/online toasts.
- **Complete web app manifest**: id, scope, language, categories, launch handling (reopening focuses
  the open window), SVG icon and install screenshots; iOS/Android home-screen meta tags.
- **Auto-Enhance training pipeline, round 3** (`training/auto-enhance-cnn/`): inputs decoded the
  way the app decodes RAWs, input-only exposure/tone/saturation augmentation, a histogram
  statistics branch, training limited to Auto's scope (Light + Vibrance + Saturation), EMA and
  other anti-overfitting measures, a held-out test split, a report comparing heuristic / CNN /
  the app's blend with recommended blend weights, and a one-change-per-variant sweep runner.
  The shipped model is unchanged until a new run passes the documented criteria.

### Changed

- **Restructured** from the previous layered architecture into a feature-based one, with an
  engine layer that has no React or DOM dependency and lint-enforced boundaries between layers.
  The state store was split from persistence and given an additive, backward-compatible schema.
- **Accessibility raised to WCAG 2.2 AA**: keyboard/numeric alternatives for every drag-only tool
  (crop, gradients, clone/heal, reordering), visible focus rings everywhere, roving-focus grid and
  filmstrip semantics, and a cross-browser/assistive-technology pass.
- **Performance**: hot interaction paths (slider drag, scrubbing) moved out of React's render
  cycle; virtualisation, code-splitting and font changes reduced the initial bundle and improved
  Largest Contentful Paint on low-end hardware; a soak test guards against long-session memory growth.
- Removed all Radix UI and TanStack packages (16 + 1), replaced by the new UI kit and the in-repo
  virtualisation core.
- **Histogram** redrawn: additive RGB fills with outlines, anchored to the bottom edge,
  with per-channel clipping indicators.
- **Light ▸ Auto** reworked: it sets the Light sliders plus Vibrance and Saturation
  (never white balance or other panels) in **one undo step** instead of "Auto Enhance" + "AI Refine".
  The AI model no longer overrides the fast estimate wholesale — each value moves toward the model
  only as far as the model is reliable for it — and values snap to each slider's step.
- **Sliders**: bipolar fill from the neutral value, the reset button left of the value, and ≥ 44 px
  touch targets across the shared controls on touch devices (mouse layouts unchanged).

### Security

- Documented threat model, a control map against OWASP ASVS 5.0 and the OWASP Top 10, and a
  supply-chain hardening pass (frozen lockfile installs, blocked lifecycle scripts, pinned CI
  actions by commit SHA, least-privilege permissions, deploy gated to the protected branch).
- Every untrusted-input parser (images, RAW, XMP, presets, LUTs, sidecars, masks, drag-and-drop
  folder trees) now enforces a size/depth/count cap before parsing, with fuzz/property tests
  proving bounded time and memory against pathological input.
- A locked-down Content-Security-Policy is verified against a snapshot test on every build, and an
  end-to-end test records every network request during a full import → edit → export → AI journey
  to prove nothing leaves the device.

### Fixed

- A round-trip test now proves a v1.3.0 project opens, upgrades, and — if rolled back to v1.3.0 —
  reads back identically, across a normal, a legacy/malformed, and a large sharded project.
- Numerous small consistency fixes surfaced by the restructuring and the accessibility/i18n
  passes; see `docs/revamp/p1-progress.md` through `p4-progress.md` for the full batch-by-batch
  record.
- Swiping vertically over a slider on touch (e.g. in Masks) edited the slider instead of scrolling.
- Values that round to zero displayed as "-0".
- A first visit that received an update in the same session kept running the old build; _Update
  now_ always reloads into the new version.
- Training pipeline: the renderer port now applies the clamp the shader's default HSL pass
  performs before vibrance, and multi-expert caches no longer store the first-listed expert
  under Expert C's filename.

### Removed

- **Interface density** (Settings ▸ Appearance ▸ Normal/Compact): one size set, with touch devices
  getting larger targets automatically; a previously saved density value is ignored.

## [1.3.0] - 2026-08-07

### Added

- Light: the Auto button now follows its instant correction with an on-device AI refinement — a small CNN trained on MIT-Adobe FiveK nudges the same sliders a little further over roughly half a second and commits its own separate undo step ("AI Refine"), so the original one-click result is always still there to fall back to if the model isn't available.

## [1.2.0] - 2026-07-23

### Added

- Masking: radial gradient masks can now be rotated — drag the new handle on the ellipse, or use the Angle slider in the panel.

### Fixed

- Masking: brush Feather now actually softens a stroke's edge — previously it stayed close to a hard edge (in both the overlay and the applied effect) almost regardless of the slider; the live preview while painting now matches the committed result too.
- Masking: the on-canvas mask outline (the draggable line/ellipse) no longer lingers on screen after closing the Masking panel.
- Masking: the red overlay no longer gets stuck hidden after releasing an adjustment slider inside the Masking panel.

## [1.1.0] - 2026-07-22

### Added

- Crop: hard 90° rotate (left/right) alongside the existing horizontal/vertical flip, with a spin/mirror animation on the canvas to cover the instant transform.
- Masking: Select Subject and Select Background now run as a single automatic step — no click on the photo needed. A person is detected first (PicoDet-S), then segmented (U²-Net) within that region, or across the whole photo when no person is found.
- Masking: the brush tool gained dedicated Feather and Flow sliders (alongside the existing Size/Density/Invert), each with a hover tooltip, plus a two-ring cursor that previews the hard core and feathered edge of the next stroke.

### Fixed

- Masking: the red mask overlay would randomly disappear while adjusting brush Size/Feather/Flow or painting another stroke. Those brush-tool settings only affect future strokes and no longer hide the overlay.
- Masking: a brush-stroke alpha-to-RGB baking bug and a missing cap on the Density slider could make a mask under- or over-report its coverage; both now read/write the mask's red channel correctly.
- Masking: the live brush cursor's edge preview and color could visually mismatch the actual painted stroke while dragging.
- Crop: a race in the Crop panel's auto-arm effect could spiral into a runaway commit loop when the panel was already open on load.

### Changed

- Crop: opening the Crop panel now arms the crop tool and shows the grid immediately; closing it commits and disarms — replacing the old manual "Crop & Straighten" toggle button.
- Masking: the red overlay is now tied to the Masking panel being open (on top of the existing "Show overlay" switch), and hides while an adjustment slider is being dragged, reappearing on release.
- Masking: Select Subject/Background's model swapped from TinySAM to PicoDet-S + U²-Net (both Apache-2.0), removing the click-to-pick step entirely.
- Masking: the AI mask is now kept as a soft, continuous coverage map instead of a hard 50% cutoff, so partially-confident regions (e.g. light clothing blending into a background) are no longer dropped from the mask.
- Masking: Select Sky has been removed — it was a heuristic, never a real model, and is superseded by the more reliable Subject/Background pipeline.
- Masking: the Refine and Smooth controls have been removed from the panel.
