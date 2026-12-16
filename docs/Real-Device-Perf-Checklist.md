# Real-device performance checklist

Every number in `perf/*.json` was measured in headless Chromium on **SwiftShader**, a CPU rasteriser (audit finding F-17).
GPU-bound figures (slider drag, first GPU frame, export) are pessimistic there and say nothing about real hardware, and
the "low-end" profile is a 4× CPU throttle, not a device. Since 2.8.0 the perf files record this: `meta.gpuRenderer` and
`meta.softwareGL`, and `bun run check:perf` warns when the run was software-rendered. This checklist is how to get numbers
that are not.

## Devices

At least one of each: a mid-range Android phone (about 4 GB RAM, Snapdragon 6-series class), an iPhone with Safari, and
a laptop with an integrated GPU. A single device is enough to start; record which.

## Before you start

1. Open RONA, **Settings ▸ About ▸ Copy diagnostic info**, and paste the text into the result. Check the `GPU:` line: it
   must **not** say "software rendering". The `CPU cores` and `Memory` lines identify the class of device.
2. Use the production build (`bun run build && bun run preview`, or the deployed site), not the dev server. Open it over HTTPS
   or on `localhost` (for an Android phone, `adb reverse`): over plain HTTP on a LAN address the browser switches off
   storage and GPU features the app uses. Close other tabs.
3. Plug the device in and leave Data Saver off (Data Saver and a low battery make the import go one photo at a time; a
   phone, tablet or device under 8 GB does so anyway).
4. Note the battery level and whether the device is warm: thermal throttling is part of the result.

## Runs

| #   | What                                                                                                                                                        | How to read it                                                                                             | Reference (software GL, for contrast only) |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Import 100 photos (12 of them RAW) into a new project                                                                                                       | Time to the first photo in the grid, and to "Imported"; the activity card shows each step                  | `e2e/perf/import-batch.spec.ts`            |
| 2   | Scroll a 1,000-photo catalogue (seeding exists only in a dev build, so this run uses `bun run dev`: Settings ▸ Performance ▸ Developer ▸ Seed demo catalog) | Smoothness by eye; for numbers use remote DevTools ▸ Performance, frame time p95 (goal ≤ 16.7 ms)          | `perf/baseline.json` `gridScroll`          |
| 3   | Open a RAW in Develop, then step ← → through five RAWs                                                                                                      | Time until editable (camera JPEG) and until the RAW is in (the note goes); ADR-0033                        | `e2e/perf/develop-open.spec.ts`            |
| 4   | Drag Exposure for 5 s                                                                                                                                       | Dropped frames; remote DevTools ▸ Performance, scripting per frame (goal p95 ≤ 8 ms)                       | none valid (F-17)                          |
| 5   | Export one 24 MP and one 48 MP photo (phone profile on a phone)                                                                                             | Time per photo from **Copy diagnostics ▸ Export traces** (per-phase timings), and whether the tab survives | `perf/export.json`                         |
| 6   | Export a batch of 5 × 48 MP                                                                                                                                 | Does the tab stay alive; memory through `chrome://inspect` ▸ Memory                                        | `e2e/perf/export-memory.spec.ts` soak      |

Remote DevTools: Android Chrome over USB (`chrome://inspect`), Safari ▸ Develop on a Mac for an iPhone.

To compare two builds on one Android phone automatically, `e2e/perf/headless-compare-phone.spec.ts` drives the phone's
own Chrome over DevTools and times each step inside the page; its header lists the commands.

## Recording

Put the pasted diagnostics (GPU line first), the device model, the build version, and one line per run into the
**Real-device results** table below. Do not edit `perf/*.json` by hand.

### Real-device results

| Date | Device | GPU line | Run | Result   |
| ---- | ------ | -------- | --- | -------- |
| —    | —      | —        | —   | none yet |

## What this does and does not close

It replaces "unknown" with measured numbers per device. It does not turn the software-GL baseline into a hardware one,
and the CI gates stay as they are until a lab exists (PRD §3, SRS-NFR-002/003).
