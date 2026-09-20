# P4 progress log — hardening, XMP read-back, release

Branch `refactor/revamp-p1`. One entry per batch; work packages refer to [SDD §17](05-SDD.md). P3 exit: [p3-progress.md](p3-progress.md) (R3 blocked only on owner/tester actions).

## Batch 4.1 — XMP read-back (WP-4.1, SRS-FTR-001…005)

Most of the reader already existed (regex-based, non-DOM; `crs:` map shared by writer and reader; unknown keys preserved for re-emit). What P4 added is the contract around it:

- **One history entry "Imported from XMP" (FTR-004).** A sidecar's settings used to arrive with no trace; now the photo opens with a single history entry of that name (Undo returns to the untouched photo). A packet with nothing LUMEN can read (a stray or empty `.xmp`) no longer marks the photo edited.
- **The checkbox really works (FTR-004).** "Read edits from .xmp / .lumen.json sidecars" only governed the drag-and-drop route; the file picker and folder routes always applied the sidecar. It is now read at import time, so it governs every route and can be flipped any time before **Import** (found by the new flow).
- **Range clamping — a gap the requirement exposed (FTR-002).** "The same trust boundary as presets" turned out to mean _finite only_: a preset, `.lumen.json`, `.xmp` or project DB with `highlights: -99999` or `temp: -500` reached the render pass. New `clampEditSettings` (engine, from the documented ranges of every slider, crop rect kept inside the image) runs in `hydrateEditSettings` and `applyPartialSettings`, so every untrusted entry point is clamped; honest values are untouched and it is idempotent. The v1.3.0 compatibility corpus and all 54 goldens are unchanged.
- **Precedence (FTR-003)** tested through `applySidecar`: a LUMEN sidecar wins and the XMP is then not read; a corrupt LUMEN sidecar falls back to the XMP; a malformed XMP is ignored.
- **Corpus and round trip (FTR-005, TC-128/130).** Two Lightroom-style fixtures written to the documented `crs:` schema (attribute form with tone curve, local-mask group, Texture and process version; element form with a black-and-white conversion) — **synthetic: no real customer sidecar is in the repo, and a sample of real Lightroom-authored files from the owner is still worth adding** — plus a hostile fixture (NaN, 1e309, out-of-range, empty, `__proto__`). A seeded 200-case property test proves LUMEN → XMP → LUMEN within one slider unit (temperature: one kelvin; exposure: 0.01 EV; crop angle: 0.01°).
- **Tests.** 547 unit, 66 flows (new: sidecar applied by default with the history entry and rating/label; checkbox off), goldens unchanged, CI green.
