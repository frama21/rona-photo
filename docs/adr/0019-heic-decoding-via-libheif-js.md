# ADR-0019 — HEIC decoding via libheif-js, lazy-loaded

**Status:** Accepted · 2026-09-24

**Context.** iPhones save photos as HEIC. LUMEN listed HEIC as supported but only passed it to `createImageBitmap`, which decodes HEIC in Safari alone; Chrome, Android and Firefox rejected every `.heic` as "undecodable". There is no platform HEIC decoder to prefer. The alternative without a dependency — parse the HEIF container and feed the HEVC tiles to WebCodecs `VideoDecoder` — is a large amount of code and works only where the device has hardware HEVC (not Firefox, not many desktops).

**Decision.** Add `libheif-js` 1.23 (the Emscripten build of libheif + libde265) as a runtime dependency. `engine/codec/decode/heic-decoder.ts` imports its ES-module bundle (WASM inlined, no extra fetch) only when native decode of a `.heic`/`.heif` fails, so Safari keeps its native path and nobody else pays for it until they import one. The primary image is decoded after a ≤ 512 MP check on its declared size (same budget as TIFF), then turned into an `ImageBitmap`.

**Consequences.**

- Size: a separate ~1.99 MB (704 kB gzip) chunk, lazy-loaded and precached by the service worker for offline use; the initial bundle is unchanged.
- Licence: LGPL-3.0. It is shipped unmodified as its own module/chunk, and users can replace it, which LGPL permits; the notice is in the SBOM.
- Security: WASM runs under the existing `'wasm-unsafe-eval'`; no new CSP directive. Decoding runs on the main thread like TIFF (a 12 MP iPhone photo decodes in well under a second on desktop); moving it into a worker is a follow-up if phones show long tasks.
- Verified with an iPhone HEIC in Chromium on the dev server and on the production build under the enforced CSP: imports in ~0.6 s, opens in Develop with correct orientation and EXIF.
