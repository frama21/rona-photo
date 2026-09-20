# Assistive-technology matrix — R3 (SRS-A11-017, TC-089, Test Plan §10.4)

Status: **prepared, not yet run.** The tools below need a person at a real device; the assistant that prepared this cannot drive NVDA, VoiceOver or TalkBack. What _is_ checked automatically is the accessibility tree the tools read from ([`e2e/flows/at-tree.spec.ts`](../../e2e/flows/at-tree.spec.ts)) and the audit in [wcag-audit-r3.md](wcag-audit-r3.md).

## Matrix (SRS-A11-017; the reduced matrix NVDA + VoiceOver applies if PRD cut line 3 is used)

| Tool      | Browser | Device  | Result  | Tester / date | Defects |
| --------- | ------- | ------- | ------- | ------------- | ------- |
| NVDA      | Firefox | Windows | not run |               |         |
| NVDA      | Chrome  | Windows | not run |               |         |
| VoiceOver | Safari  | macOS   | not run |               |         |
| VoiceOver | Safari  | iOS     | not run |               |         |
| TalkBack  | Chrome  | Android | not run |               |         |

## Scripts and what to expect

Use the Indonesian UI for step 6 and repeat step 3 once in each language. **Pass** = the task is completed with the tool alone and the expected text is spoken.

| #   | Task                               | Steps                                                                                                                     | Expected announcement / accessible name                                                                                                                                                                                            |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Open a project                     | Welcome → **New project** (or open a recent one) → name it → Create                                                       | Dialog "New project"; focus lands in the name field; on success the Library opens                                                                                                                                                  |
| 2   | Navigate the grid, open a photo    | Tab into "Photo grid"; arrows, PageDown, Home/End; Enter selects, Space toggles; double-activate or press the Develop tab | "Photo grid, grid, N rows, M columns"; each cell "photo.jpg, 3 stars, Green label, picked"; one Tab stop for the whole grid; the Develop canvas: "Image viewer … photo.jpg. 6000 × 4000 px. No edits. Showing the edited version." |
| 3   | Change Exposure and hear the value | Tab to the "Exposure" slider; ↑/→ steps, Shift = ×10; or type a number in its field                                       | "Exposure, slider, +0.50" (value text follows the language: "+0,50" in Indonesian); the value is repeated at most every 250 ms while holding a key                                                                                 |
| 4   | Crop numerically                   | Crop & Straighten tool → X / Y / Width / Height fields; Tab to a handle ("Resize crop, right edge") and use arrows        | "Crop 3000 × 2000 px, at 600, 400" after each change; handles are buttons; Escape reverts, Enter applies                                                                                                                           |
| 5   | Export and hear completion         | Export → destination Downloads → Export                                                                                   | Dialog "Export" with the one-line summary; progress and "exported" are announced without moving focus; focus returns to the Export button on close                                                                                 |
| 6   | Switch language, hear labels       | Settings ▸ General ▸ Language ▸ Bahasa Indonesia                                                                          | `<html lang>` becomes `id`; the open dialog re-renders in place ("Pengaturan"); the screen reader switches voice/pronunciation                                                                                                     |

Also confirm on each tool: a toast that appears is announced once; a destructive confirm ("Remove … from the catalog?") is read with its buttons; Escape releases every dialog; the gradient and spot handles ("Gradient start point", "Spot 1, destination ring") can be reached with Tab and moved with arrows.

## How to record a run

Copy a row above, write pass/fail per step, and file each defect with the tool, browser, version and the exact spoken text. An S1/S2 defect blocks R3 (Test Plan §4, gate P3).

## Cross-browser smoke (SRS-NFR-023/027, TC-155)

`pnpm test:xbrowser` (Firefox and WebKit projects; `pnpm exec playwright install firefox webkit` once):

- **WebKit** (Playwright's build): Welcome, Help, Settings and the language switch pass. It is a private-mode context — OPFS is unavailable and IndexedDB refuses Blobs — so the import journey there checks the _failure_ path instead: a readable message, and no stuck "Importing…". The full import → edit → export journey on Safari needs the real browser (row "VoiceOver · Safari" above is the natural moment).
- **Firefox:** could not be launched in the development sandbox used for this batch (macOS sandbox refuses its content process); the spec is in place for the Linux CI job.
