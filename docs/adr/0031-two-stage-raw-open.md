# ADR-0031 — Two-stage RAW open: edit from the camera preview at once, swap in the real decode when it lands

**Status:** Accepted · 2026-10-22 (SRS-ENG-013). Supersedes ADR-0029's "no second source" and "cold open unchanged".
_Superseded in part by [ADR-0050](0050-smart-preview.md) (2026-12-03):_ decision 1 (stage 1 is editable) — the camera preview is now view-only and editing starts on the half-size linear source; decision 4 (the White Balance note) — it shows only in the view-only JPEG stage. The rest stands.

**Context.** A RAW opened for the first time (no linear cache yet) could not be edited until LibRaw, the area-average to
the preview size and the display render had all finished. ADR-0029 left that wait alone on purpose ("not shortened at the
cost of quality"): ~7 s on a desktop and ~10 s on a throttled CPU for 20+ MP Canon files. A phone is a "constrained"
device (ADR-0028): no warm-up and no read-ahead, so almost every first open there is cold. The user waited with the photo
on screen but locked.

**Decision.**

1. **Stage 1.** For a cold RAW, `openEditSource` returns at once with the preview that import stored
   (`previews/<id>.jpg`: the camera's embedded JPEG, or a half-size render when the file had none) as an 8-bit bitmap and
   `preview: true`. Develop sets the controller's source to that bitmap and clears `loading`: the photo can be edited.
   No extra decode is needed.
2. **Stage 2.** The same call starts the real decode through the shared load (`join(...)`), so de-duplication, abort and
   foreground priority are unchanged. When it resolves the hook calls `controller.setSource(bitmap, linear)`. Settings,
   masks, history and the view are not touched; the texture is re-uploaded on the next frame, as for any source swap.
3. **Gate.** The preview is used only if its shape matches the photo's (aspect within 1%). Otherwise the open waits for
   the decode, exactly as before. A cached RAW (linear source on disk or read ahead) and every non-RAW path are unchanged.
4. **Honesty.** While stage 1 is up the viewer says "Preview — loading the RAW…" and the White Balance panel says its
   values are approximate. The final source is still the AHD 1920 px linear image; export is untouched and still decodes
   the original. Half-size is never the final source.

**Known limits.**

- Stage 1 is the camera's JPEG, not RAW pixels. It carries the camera's tone curve and has no PV2 camera profile, so the
  same slider values look different on it than on the PV2 source (display-referred tone maths vs the linear prologue,
  `baselineExposure`, camera matrix, relative vs absolute white balance), and Profile / Amount do nothing until stage 2 —
  the same reason ADR-0030 stopped previewing PV2 on the 8-bit demosaic. Expect a visible tone/colour change at the
  swap. An edit made in stage 1 is kept as numbers and re-read by PV2.
- Export is not blocked during stage 1. It reads the original and the settings, so the file is the PV2 look; it can
  differ from what the preview showed. (Blocking it needs the navbar, an app-layer component, to read Develop state.)
- The preview and the decoded image can differ by a few pixels in size (1920 × 1080 vs 1920 × 1087 for the Panasonic LX7
  fixture); crop and retouch are stored as fractions, so they keep their place.

**Results** (Panasonic LX7 fixture, 12 MP, production build, Playwright Chromium on SwiftShader, Data Saver profile so
there is no warm-up; click → editable, and click → real decode in):

| CPU | Editable before | Editable after | Real decode in (after) |
| --- | --------------- | -------------- | ---------------------- |
| ×1  | 1.9 s           | 0.2–0.9 s      | 2.3–2.5 s              |
| ×4  | 3.8 s           | 1.3–1.6 s      | 3.3–4.1 s              |

The real decode is not faster (it is the same work); only the wait to start editing is. The decode's own stages were
timed (`raw-full:*` in `window.__ronaImportPerf`, dev build): file read 45 ms, LibRaw open 136 ms, metadata 11 ms, AHD
319 ms, area-average 174 ms, display render 149 ms. For this small file most of the ~2 s is not decode, so the gain on
a large CR2 or a phone DNG should be larger; it has not been measured on those or on a real device
(`docs/Real-Device-Perf-Checklist.md` rows 1 and 3).

**Consequences.** `OpenedSource.preview` marks a preview-stage open; `useDevelopUiStore.rawPreview` carries it to the
UI. A photo change during stage 1 aborts the decode as before and drops the swap.

## Follow-up (2026-10-22): can the camera's JPEG look be fitted from the RAW? (spike, not built)

The owner asked whether preview, editing and export could share the camera-JPEG look, with export still built from the
RAW. The idea was a per-photo colour transform fitted RAW → embedded JPEG and used in place of the camera profile, on the
one linear render path. Before building it, a spike measured how close a _global_ colour transform can get (Panasonic LX7
fixture, one photo; the 960 px render of the PV2 as-shot rendering against the embedded JPEG, both stretched to 480 × 270,
fitted on the even columns, ΔE2000 measured on the odd columns):

| Both images blurred by | Unfitted PV2 | 1D per-channel curves | 17³ LUT    |
| ---------------------- | ------------ | --------------------- | ---------- |
| none                   | 6.7 / 16.3   | 6.5 / 15.7            | 6.2 / 14.5 |
| radius 4 px            | 2.8 / 4.8    | 1.9 / 4.5             | 2.7 / 5.4  |
| radius 10 px           | 2.5 / 3.7    | 1.6 / 3.2             | 2.4 / 4.8  |

(mean / 95th percentile.) What it says:

- **Colour alone** differs by ΔE ≈ 2.5–2.8 today (the same figure ADR-0023 measured over 101 CR2). A fitted look brings it
  to ≈ 1.6–1.9: better, but not the ΔE < 1 that would pass for identical. The gate set for building it (mean ≲ 1.5, p95 ≲ 4)
  is met only at the heaviest blur.
- **The rest is not colour.** Unblurred, ΔE is 6+ whatever the transform is: the camera JPEG is sharpened, has local contrast
  and its geometry is a few pixels off the RAW's (1920 × 1080 vs 1920 × 1087). A colour transform cannot reproduce that.
- A 17³ LUT fitted to one photo over-fits (worse than 1D curves on held-out pixels); a robust fit would need a model per camera.

Conclusion: a bit-for-bit or "1:1" match with the camera's JPEG is not reachable from the RAW with a colour transform. The
fitted look would shrink the colour gap by about a third and leave the detail gap. Not built; see the report to the owner.
