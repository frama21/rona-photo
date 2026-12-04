# ADR-0050 — Smart Preview: camera JPEG view-only, half-size source editable, AHD final; neighbours built in the background

**Status:** Accepted · 2026-12-03 (SRS-ENG-013, SRS-PRF). Supersedes ADR-0031 decisions 1 and 4, ADR-0033 decisions 2 and 3,
and restores ADR-0029 decision 5 (read-ahead decode) for devices that are not constrained.

**Context.** The owner wants speed without quality loss, and one picture in Develop, the Library thumbnail and the
export. Today a cold RAW is edited on the camera JPEG (ADR-0031), which runs other slider maths than PV2 and cannot recover
clipped highlights (ADR-0033); the real decode takes 2.2–2.4 s and the cache holds at most 20 sources of 16.7 MB.

Measured on six real Canon CR2 files (20.8–25.5 MB, AHD 5202×3464, both sources reduced to 1920×1279; Chromium headless,
SwiftShader, desktop; the machine was shared, about ±10%). This is the authoritative set:

| What                                      | Half-size (2×2 bin) | AHD          |
| ----------------------------------------- | ------------------- | ------------ |
| Cold decode to a linear 1920 px image     | 0.8–0.9 s           | 2.2–2.4 s    |
| LibRaw demosaic stage                     | 480–500 ms          | 1580–1680 ms |
| Peak memory of one decode                 | 165–215 MB          | 385–447 MB   |
| ΔE2000 vs AHD, as shot (mean / p95)       | 1.34 / 3.2–4.1      | —            |
| ΔE2000 vs AHD, Clarity 50 + Sharpening 60 | 1.95 / 4.1–5.8      | —            |
| Acutance vs AHD                           | 0.98–1.04           | 1            |

The best shift between the two is (0, 0) on every file (any 1 px shift doubles ΔE), so the residual is detail, not a
global colour or tone shift. Half-size is not "visually identical" to AHD (a 0.5 / 1.5 gate fails), which is why it is an
interim source only. The Panasonic LX7 fixture (2.26 MP) gave worse numbers (ΔE 2.9, half 11% softer) and is a caveat, not
a basis: it is too small for the half-size trade-off.

**Decision.**

1. **The final source of a RAW stays AHD** (`decodeRawFull`, 1920 linear). Thumbnails, the Smart Preview cache and
   export always come from it. A half-size source is never cached.
2. **A cold open has three steps.** The camera JPEG (import's `previews/<id>.jpg`) shows at once, **view-only**; the
   half-size linear decode (`decodeRawInterim`, same PV2 maths) makes the photo editable (`rawPreview` `"interim"`,
   note "Refining…"); the AHD decode then swaps in (`"none"`) and is cached. Settings, masks, history and view survive the
   swaps. If the half-size decode fails the photo stays view-only until AHD. Both decodes are foreground for the open
   photo, de-duplicated by photo, run one after the other (one LibRaw at a time) and aborted when the user moves on.
3. **The photo match (ADR-0032) is fitted on the half-size source** before editing starts, so the AHD swap brings no
   colour change; a cached open keeps the old rule. With no half-size source it is fitted on AHD, as before.
4. **Neighbours are built in the background** (desktop): with the warm-up of edited RAWs, the two neighbours of the open
   photo (next, previous in filmstrip order) are decoded with AHD at background priority and cached; a foreground open
   promotes the decode and joins it, and another foreground decode stops it. On a constrained device
   (`importProfile().concurrency === 1`, phones) a neighbour is read from the cache only, never decoded.
5. **Storage is a byte budget**, `min(2 GB, 10% of navigator.storage.estimate().quota)`, per browser and device (OPFS
   and IndexedDB). Without a quota estimate the old count (`LINEAR_CACHE_MAX` 20) applies. Order is the LRU kept in
   localStorage; eviction takes photos without edits first, then edited ones, least recently used first in each group, and
   never the photo just used. File sizes are recorded beside the order (unknown ones count as 17 MB).

**Lossless linear codec** (C-core, `encodeLinearCache` / `decodeLinearCache`, now asynchronous): RGB half floats,
byte-shuffled, deflate. 8.3–8.7 MB per source at 1920×1279 (mean 8.5, against 17.7 MB for RGBA half), encode 306–372 ms,
decode 70–83 ms (258–291 ms with a 4× CPU throttle), bit-exact. About 40% over the 6 MB goal, accepted by the owner. Lossy
variants (q10, 4.7 MB) reached the size but cost ΔE up to 2.1 and were not adopted.

**Findings not adopted.**

- **`gamm` linear output** works in the vendored LibRaw (max linear diff 1.5e-5, ΔE 0.095 at worst) and would save the
  LUT lookup (about 115 ms of AHD's 270 ms `toLinear`), but gave no measured speed gain on the small fixture; valid, not adopted. The stale comment saying LibRaw ignores `gamm` is wrong for this build.
- **More than one worker (N=2, N=3)** gave 1.2× and 1.6× on the 2.2 MP fixture at the cost of 31–54 MB per extra
  instance and more on real files: **N = 1 stays**; it also keeps the half-size-then-AHD order simple.

**Consequences.**

- A cold RAW shows the camera picture at once, is editable after about 0.8–0.9 s (desktop, 24 MP CR2) and is final after
  2.2–2.4 s, against waiting 2–7 s for edits to be right. The first slider moves on the half-size source; on the swap only
  fine detail changes.
- Editing is off while only the JPEG shows (the panel is inert; no new visual). Design system: a disabled state for the
  Develop panel would make it visible; none exists yet.
- Storage per project is at most 2 GB (about 235 sources) instead of about 335 MB; a quota smaller than 20 GB lowers it.
- Desktop pays background CPU and about 0.4 GB transient memory per neighbour decode; phones read neighbours from the
  cache only and stay cold on a first open (view-only JPEG, then half-size editable). Phone timings are not measured:
  the CPU throttle does not slow the LibRaw worker.
- `loadEditSource` and its callers (masks, AI, sync, thumbnails, export guard) still get AHD.
