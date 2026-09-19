# LUMEN — Security

LUMEN is a **100% client-side** photo editor: a static bundle of HTML, JS and
WebAssembly with **no backend, no accounts, and no server-side code**. Its
central promise — _your photos never leave your device_ — is a security property,
not just a marketing line, and this document describes how the codebase upholds
it, what it defends against, and how to report a problem.

This document is descriptive: every control below points at real code you can
open. When you change security-relevant code, keep this file in sync.

---

## 1. Security model

| Principle                  | What it means in LUMEN                                                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Client-only**            | No server, no database, no auth. Decode (`libraw-wasm`), edit (WebGL2/WebGPU), AI (`onnxruntime-web`) and export all run in the browser tab. There is no server to breach and no account to take over.                                          |
| **Zero image-data egress** | The app makes **no network request carrying your image data**. `connect-src 'self'` in the CSP forbids cross-origin fetch/XHR/WebSocket; the only `fetch()` calls in `src/` are same-origin loads of `/models/*.onnx` and the ONNX/LibRaw wasm. |
| **Local-first storage**    | Originals stay in _your_ folder (File System Access API) or in OPFS; edits live in a per-project JSON database next to them. Nothing is uploaded.                                                                                               |
| **Least privilege**        | The app requests no camera, microphone, geolocation, USB, serial, Bluetooth or payment capability. `Permissions-Policy` denies them at the platform layer so a compromised dependency cannot reach them.                                        |
| **Defence in depth**       | A strict CSP, cross-origin isolation, clickjacking protection, and input-validation at every untrusted boundary — no single control is load-bearing on its own.                                                                                 |

---

## 2. Threat model

### Assets to protect

1. **The user's photos and edits** — confidentiality (never exfiltrated) and
   integrity (never corrupted by a malicious input file).
2. **The user's session / device** — no code execution, no clickjacked
   destructive actions, no denial of service that wedges the tab.

### In-scope threats (and where they are addressed)

| #   | Threat                                                                                                                                                                                                                                 | Control                                                                                                                 | §      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------ |
| T1  | **Malicious input files** — a crafted RAW/TIFF/JPEG/PNG, EXIF, `.xmp`/`.lrtemplate` preset, `.cube` LUT, preset JSON, or `.lumen.json`/`.lumen-db.json` sidecar causing memory blow-ups, infinite loops, injection, or type confusion. | Bounds + validation at every decoder/parser boundary.                                                                   | §5     |
| T2  | **Data exfiltration** — any code path that ships image bytes off-device.                                                                                                                                                               | `connect-src 'self'`; all model/wasm loads same-origin; no analytics/telemetry/beacons anywhere in `src/`.              | §1, §4 |
| T3  | **DOM XSS** — user-controlled strings (filenames, EXIF, keywords, labels, project/preset names, watermark text) reaching an executable sink.                                                                                           | React auto-escaping; **no** `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` in `src/`; strict `script-src`. | §4     |
| T4  | **Clickjacking** — framing the deployed app to trick a user into a destructive local click.                                                                                                                                            | `X-Frame-Options: DENY` on every production response.                                                                   | §4     |
| T5  | **Supply chain** — a vulnerable or malicious dependency.                                                                                                                                                                               | Pinned lockfile, `pnpm audit` clean, transitive-CVE override, conservative upgrade policy.                              | §6     |
| T6  | **Client-side DoS** — a small file that hangs or OOMs the tab.                                                                                                                                                                         | IFD-cycle detection, megapixel/page caps, bounded mask/stroke counts, LRU-bounded object-URL cache.                     | §5, §7 |

### Out of scope / non-threats

- **Anything requiring a server** — there is no backend, so no server-side auth,
  rate-limiting, SQL injection, SSRF, or session-fixation surface exists.
- **A user opening their own malicious file to attack only themselves** is
  bounded to that tab; we still fail safe (no hang/OOM, no cross-origin leak).
- **Physical/device compromise** and **browser-engine 0-days** are out of scope;
  cross-origin isolation (§4) narrows the Spectre-class surface as defence in depth.

---

## 3. Where security is configured

| File                                                                               | Role                                                                                                                                |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [`vite.config.ts`](../vite.config.ts)                                              | The CSP string, the dev/preview security headers, and the document-scoped CSP delivery (`cspMetaPlugin`, `previewCspHeaderPlugin`). |
| [`index.html`](../index.html)                                                      | Ships the built CSP `<meta>` tag; `robots`/`noindex`; no inline `<script>`.                                                         |
| [`firebase.json`](../firebase.json)                                                | **Production** security headers on the Firebase host (the meta CSP travels with the HTML, but COOP/COEP/HSTS/XFO are header-only).  |
| [`public/robots.txt`](../public/robots.txt)                                        | `Disallow: /` — keep the private tool out of search indexes.                                                                        |
| `src/helpers/**`, `src/features/**/api/**`, `src/entities/**`, `src/shared/api/**` | Input validation and safe parsing (§5, §7).                                                                                         |
| [`package.json`](../package.json) `pnpm.overrides`                                 | Transitive-dependency security floor (§6).                                                                                          |

---

## 4. Delivery-layer controls (headers & CSP)

### Content-Security-Policy

The policy is defined once in `vite.config.ts` and injected into the built
`index.html` as a `<meta http-equiv="Content-Security-Policy">` tag at build time
(`cspMetaPlugin`). A static bundle has no server of its own, so the meta tag is
what travels to whatever host serves `dist/`.

```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' blob: data:;
connect-src 'self';
font-src 'self';
worker-src 'self' blob:;
manifest-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none'
```

- `connect-src 'self'` is the technical backbone of the zero-egress promise.
- `script-src` has **no** `'unsafe-inline'` and **no** `'unsafe-eval'`. The single
  `'wasm-unsafe-eval'` allows WebAssembly compilation without allowing arbitrary
  JS `eval`.
- `object-src 'none'`, `base-uri 'self'`, `form-action 'none'` shut off legacy
  injection vectors.

**Two deliberate constraints — do not "fix" them:**

1. **The CSP is build-only.** `@vitejs/plugin-react` injects its React-Refresh
   preamble as an _inline_ script in dev; a policy without `'unsafe-inline'`
   would blank the dev app. A dev CSP could exist only by weakening it — worse
   than none, because it would pass while the real policy fails. **`pnpm preview`
   is the CSP check.**
2. **The CSP must stay document-scoped — never a blanket `/*` header.** A
   dedicated worker fetched over http(s) takes its CSP from _its own_ response
   headers. If `/workers/*.js` inherited `script-src 'self' 'wasm-unsafe-eval'`,
   libraw's Emscripten glue — which calls `new Function` — would be forbidden and
   **every RAW would silently fail to decode**. The `<meta>` tag is
   document-scoped by construction; `previewCspHeaderPlugin` keys the preview
   header off `Accept: text/html`. `firebase.json` therefore does **not** put a
   CSP on `source: "**"`.

### Cross-origin isolation & other headers

These are header-only (a `<meta>` tag cannot carry them), so they are sent by the
Vite dev/preview server (`securityHeaders` in `vite.config.ts`) **and** by the
production host (`firebase.json`, `source: "**"`). The two lists mirror each other.

| Header                         | Value                                                                                                               | Why                                                                                                                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cross-Origin-Opener-Policy`   | `same-origin`                                                                                                       | Cross-origin isolation — **required** for the threaded WASM/`SharedArrayBuffer` RAW (`libraw-wasm`) and AI (`onnxruntime-web`) path. Without it, `SharedArrayBuffer` is undefined and RAW decode hard-fails in production. Also a Spectre-class boundary. |
| `Cross-Origin-Embedder-Policy` | `require-corp`                                                                                                      | Completes cross-origin isolation. All subresources (models, wasm, workers, fonts) are same-origin, so none need an explicit CORP header.                                                                                                                  |
| `Cross-Origin-Resource-Policy` | `cross-origin`                                                                                                      | Lets the isolated document load its own same-origin subresources.                                                                                                                                                                                         |
| `X-Frame-Options`              | `DENY`                                                                                                              | Clickjacking defence. The CSP's `frame-ancestors` is ignored in a `<meta>` tag, so this header carries it; it is inert on non-document responses, so it is safe on `source: "**"`.                                                                        |
| `X-Content-Type-Options`       | `nosniff`                                                                                                           | Stops MIME-sniffing of responses.                                                                                                                                                                                                                         |
| `Referrer-Policy`              | `no-referrer`                                                                                                       | A privacy-first tool leaks no `Referer`.                                                                                                                                                                                                                  |
| `Permissions-Policy`           | `camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()` | Denies powerful features LUMEN never uses; `browsing-topics=()` opts out of the Topics API.                                                                                                                                                               |
| `Strict-Transport-Security`    | `max-age=63072000; includeSubDomains; preload`                                                                      | Refuses plaintext downgrade for the origin. (Only keep `includeSubDomains`/`preload` if every subdomain of the apex is HTTPS-only.)                                                                                                                       |

> **Deploying elsewhere?** Any host must reproduce these headers and keep the CSP
> document-scoped. See [README ▸ Deployment](../README.md#deployment).

---

## 5. Untrusted-input handling

Every file the user opens is untrusted. Each decoder/parser fails **closed** —
bounded work, then a clean "unsupported"/best-effort fallback, never a hang, OOM,
injection, or type confusion.

### Image decoding — [`src/helpers/image-decoders/decode-image.ts`](../src/helpers/image-decoders/decode-image.ts)

- **TIFF IFD-cycle guard.** UTIF walks the IFD linked list with an unbounded
  `while(true)` and no cycle detection; a crafted next-IFD offset pointing back at
  an earlier IFD would spin the main thread forever (an infinite loop never throws,
  so no `try/catch` could recover it). `validateTiffChain` pre-scans the chain with
  a visited-offset `Set`, a hard IFD cap (`MAX_TIFF_IFDS = 64`), and a bounds check
  on every read, rejecting cyclic/over-long/out-of-bounds chains before UTIF runs.
- **TIFF dimension bomb.** UTIF allocates ~`w·h·4` bytes straight from the file's
  declared `t256`/`t257` tags. The decoder now picks the largest page from the
  _declared_ dimensions **without** decoding every page (multi-page amplification),
  rejects a page over `MAX_TIFF_MEGAPIXELS = 512`, and pixel-decodes only that one
  page.
- **RAW** decodes through `libraw-wasm` in isolation; any failure is caught and
  reported as `UnsupportedFormatError`, never fatal to the import batch.

### EXIF — [`src/helpers/exif-parser/`](../src/helpers/exif-parser/)

Parsed with `exifreader`. Extracted strings are rendered by React (auto-escaped);
they never reach an HTML/script sink.

### Presets, XMP sidecars & imported settings

- **No XXE / entity-expansion.** XMP is parsed with **regular expressions**, not a
  DOM/XML parser ([`xmp.ts`](../src/features/presets/api/xmp.ts)), so external-entity
  and billion-laughs attacks have no surface.
- **Safe re-emit.** When LUMEN re-writes an `.xmp`, unmodelled Lightroom values are
  only echoed back verbatim if they validate as a balanced, whitelisted `rdf:`
  container (`isStructuredCrsValue`); anything else is XML-escaped, so a crafted
  sidecar cannot break out of its element and inject markup into the file LUMEN
  writes to the user's folder.
- **No prototype pollution.** Imported settings are merged **onto the default
  shape's keys** (`hydrateEditSettings` → `mergeOnto` iterates `Object.keys(base)`,
  the trusted defaults), so `__proto__`/`constructor` from a malicious JSON are
  never copied. The preset path (`applyPartialSettings`) additionally guards each
  key with `Object.hasOwn(defaults, key)`.
- **Finite clamping.** Numeric fields from a preset/sidecar are coerced and
  `Number.isFinite`-checked before use, so `{"exposure": 1e400}` (→ `Infinity`) or a
  wrong-typed value can't reach `gl.uniform1f` and poison a render pass.
- **Mask hydration.** Sidecar masks are coerced per-kind onto valid defaults
  (`hydrateMasks`, [`src/entities/mask/model/hydrate.ts`](../src/entities/mask/model/hydrate.ts)):
  unknown `kind` dropped, geometry `Number.isFinite`-guarded, stroke/point counts
  bounded — a crafted `.lumen.json` cannot inject NaN geometry or a render-time
  `TypeError`.
- **Model output is untrusted too.** The Auto-Enhance CNN's output vector
  (`decodeAutoEnhanceCNNOutput`, `features/ai-enhance/lib/auto-enhance-cnn.ts`)
  reaches slider state and then GL uniforms, so non-finite elements are dropped and
  every value is clamped to its slider range before being applied. All inference
  failures resolve to `null` (heuristic result stands) rather than throwing.

---

## 6. Supply chain

- **`pnpm audit` is clean** (no known vulnerabilities). Run it in CI.
- **Transitive-CVE override.** `package.json` `pnpm.overrides` pins
  `handlebars` (a transitive dev dependency of the ESLint boundaries plugin) to a
  patched version regardless of what pulls it in.
- **Pinned & reproducible.** `pnpm-lock.yaml` is committed; installs are
  deterministic.
- **Conservative upgrade policy.** Runtime and build-tooling upgrades are adopted
  only when the whole toolchain supports them. As of this writing, **TypeScript 7**
  and **ESLint 10** are intentionally _held back_: the surrounding plugin ecosystem
  (`typescript-eslint`, `eslint-plugin-react`, …) has no compatible release yet, so
  adopting them would break linting/type-checking for no security gain. They will
  be adopted when the ecosystem catches up. No shipped dependency is affected.

---

## 7. Storage, filesystem & resource safety

- **Path traversal is not reachable.** All paths derive from real directory entries
  within the user-granted folder, and the File System Access API itself rejects
  `..`/`/` in handle names; the walkers in
  [`filesystem-api.ts`](../src/shared/api/filesystem-api.ts) fail safe in `try/catch`.
- **Atomic writes with recovery.** The project DB is written via a swap-file commit
  with a `.bak` sibling, so a crash mid-write is recoverable.
- **Object-URL cache is bounded.** [`storage.ts`](../src/shared/api/storage.ts)
  LRU-evicts object URLs past `MAX_URL_CACHE`, so scrolling a very large catalog
  cannot grow resident memory without bound.

---

## 8. Verifying the security posture

```bash
pnpm run ci        # lint (incl. FSD import-boundary enforcement) + typecheck + test + build
pnpm audit         # dependency vulnerabilities — expect "No known vulnerabilities found"
pnpm preview       # validate the production CSP (it is absent in `pnpm dev` by design)
```

After deploying, confirm on the live site that **`self.crossOriginIsolated === true`**
(so `SharedArrayBuffer` and the RAW/AI path work) and that the response carries
`X-Frame-Options: DENY` and the COOP/COEP headers.

---

## 9. Reporting a vulnerability

LUMEN is a private, client-side tool. If you believe you have found a security
issue:

- **Do not** open a public issue with exploit details.
- Report it **privately to the maintainer** (<workofjar@gmail.com>), including a description, affected file/flow,
  and a minimal reproduction (e.g. the crafted input file).
- Because there is no backend, most findings will be **client-side DoS** or
  **input-parsing** issues; please include the exact file that triggers it.

There is no bug-bounty program. Fixes are shipped in the normal release flow and
noted in the changelog below.

---

## 10. Hardening changelog

The security review that produced this document made the following changes
(all verified: `pnpm run ci` green, `pnpm audit` clean):

- **TIFF decoder** — added IFD-cycle detection + IFD-count/megapixel/page caps
  (`decode-image.ts`), closing a main-thread hang and a dimension-bomb OOM from a
  crafted `.tif`.
- **XMP re-emit** — unmodelled sidecar values are now validated/escaped before
  being written back, closing an XML-injection into LUMEN-authored `.xmp` files.
- **Imported settings** — finite-clamping + key-whitelisting on the preset and
  sidecar ingestion paths (`settings-utils.ts`, `hydrate.ts`).
- **Sidecar masks** — per-kind validation/coercion (`hydrateMasks`) so a crafted
  `.lumen.json` can't inject NaN geometry into the renderer.
- **Object-URL cache** — LRU-bounded to cap resident memory (`storage.ts`).
- **Production headers** — `firebase.json` now sends COOP/COEP/CORP,
  `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy` and HSTS (previously only the CSP `<meta>` reached prod, so
  the deployed site had no cross-origin isolation and no clickjacking defence).
  Dev/preview `Permissions-Policy` added for parity.
- **Supply chain** — `handlebars` pinned via `pnpm.overrides`; test runner and
  build/runtime libraries updated; `pnpm audit` clean.
- **FSD enforcement made real** — the ESLint boundary rule now resolves the
  `@`-path aliases, so cross-layer violations actually fail lint (they were
  silently ignored before).
