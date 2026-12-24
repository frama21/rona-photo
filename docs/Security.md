# Security Design & Assurance (OWASP-aligned)

**Product:** RONA v2 · **Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [README](README.md) · [PRD](PRD.md) (`REQ-SEC-*`) · [SRS](SRS.md) (`SRS-CON`, `SRS-NFR-010…019`) · [SDD](SDD.md) · [Test Plan](Test-Plan-and-QA.md) · [Principles](Engineering-Principles.md)

> **Scope in one sentence.** RONA has **no backend, no accounts and no telemetry**: its security job is to (1) never let user content leave the device, (2) never let a hostile file, dependency or update harm the user, and (3) fail closed. Standards used: **OWASP ASVS 5.0** (17 chapters, three levels), **OWASP Top 10:2025**, and OWASP cheat sheets. Numeric limits below reflect what P0 measurement and P4 review settled on; where no file-size cap is listed, none is enforced (structural/dimension limits still apply).

---

## 1. Introduction

### 1.1 Security objectives

| Objective              | Meaning                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Confidentiality**    | Photos, edits, metadata and settings never leave the device; no third-party requests; no telemetry                     |
| **Integrity**          | Originals are never modified by edits; a hostile input cannot corrupt the project; code and models are what we shipped |
| **Availability**       | A malformed file or huge folder cannot hang or crash the tab; failures are contained and recoverable                   |
| **Privacy by default** | Sensitive metadata (e.g. GPS) is not exported by accident; diagnostics contain no content                              |
| **Verifiability**      | Every control has a test or an inspection (doc 06)                                                                     |

### 1.2 Applicable levels (A-07)

No enterprise or regulatory client. Target: **ASVS 5.0 Level 1 for all applicable requirements, Level 2 for file handling, input validation, frontend security, configuration, data protection, secure coding and error handling**. Several chapters (authentication, session, authorization, tokens, OAuth, WebRTC, API) are **not applicable** because there is no server or identity (§5.1).

## 2. Security principles

1. **Zero egress by construction** — `connect-src` is `'self'` plus the loopback WebSocket of the opt-in MCP bridge for AI agents (ADR-0047), no third-party assets, no analytics; verified by a network test (with the bridge off there is no request at all).
2. **Defence in depth** — CSP + isolation headers + input validation + bounded resources + safe APIs; no single control is load-bearing.
3. **Fail closed** — unknown formats, bad hashes, newer schemas and malformed data are rejected or opened read-only, never "best effort" with write access.
4. **Least privilege** — request File System Access only for the chosen folder; deny unused browser features by policy.
5. **Validate at the boundary, once** — coerce and clamp untrusted data where it enters; the rest of the code trusts typed data.
6. **Minimal dependencies** — every dependency is attack surface; prefer platform APIs.
7. **Secure by default and by design** — safe defaults (export privacy), no insecure options exposed.
8. **Simplicity** — fewer moving parts, fewer vulnerabilities (KISS).

## 3. Assets, actors and trust boundaries

### 3.1 Assets

A1 the user's photos and edits · A2 project database, edit journal, backups, shared catalog and sidecars · A3 preferences · A4 app code and models integrity · A5 the user's device resources (CPU, memory, storage) · A6 the user's privacy (location, camera data).

### 3.2 Actors

The user (trusted); **hostile file author** (crafts an image/RAW/XMP/preset/LUT/sidecar the user opens); **network attacker** (on-path, mitigated by HTTPS/HSTS); **supply-chain attacker** (npm/CI/hosting compromise); **malicious co-tenant content** on the same origin (should not exist); **curious observer** (shoulder/other apps — out of scope).

### 3.3 Trust boundaries

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted inputs"]
    F1["Image / RAW / TIFF files"]
    F2["XMP, .lrtemplate, preset JSON"]
    F3[".cube / .3dl LUT"]
    F4["Project DB, shared catalog, .rona.json sidecars"]
    F5["Folder / file names, drag-drop trees"]
    F6["localStorage values"]
    F7["URL path"]
    F8["MCP bridge calls (opt-in, loopback)"]
  end
  subgraph Boundary["Validation layer (core/entities, core/codecs)"]
    V["Bounds, coercion, hydrate, whitelist"]
  end
  subgraph Trusted["Trusted, typed state"]
    S["Store, renderer, encoders"]
  end
  subgraph Supply["Delivered code"]
    C1["App bundle and workers"]
    C2["WASM: LibRaw, ONNX Runtime"]
    C3["ONNX models"]
  end
  Untrusted --> V --> S
  Supply --> S
  Host["Static host + CI"] --> Supply
```

## 4. Threat model

Threat register (STRIDE-style, plus privacy). "Ctrl" lists the controls; "Verify" cites the doc 06 case.

| ID   | Threat                                                                                                    | Category         | Key controls                                                                                                                                            | Verify         |
| ---- | --------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| T-01 | Crafted image/RAW/TIFF triggers decoder bug, hang or memory blow-up                                       | DoS, Tampering   | TIFF/HEIC dimension checks before allocation; caps (§7); RAW in worker with timeout; failures → `UnsupportedFormat`, batch continues                    | TC-145, TC-104 |
| T-02 | Any code path sends image bytes or metadata off-device                                                    | Info disclosure  | `connect-src 'self'`; no analytics/beacons; same-origin models/WASM/fonts; e2e network assertion                                                        | TC-143         |
| T-03 | DOM XSS through file names, EXIF, keywords, labels, preset/collection names, watermark text               | Elevation        | React escaping; no unsafe sinks (by review, no lint rule); strict `script-src`; Trusted Types trial                                                     | TC-012, TC-144 |
| T-04 | Clickjacking of the deployed app                                                                          | Spoofing         | `X-Frame-Options: DENY` (and header `frame-ancestors` on HTML documents)                                                                                | TC-016         |
| T-05 | Malicious or vulnerable dependency, build tool or transitive package                                      | Tampering        | Lockfile, frozen installs, blocked lifecycle scripts, audit, SBOM, allow-list policy, forbidden list (§9)                                               | TC-146, TC-158 |
| T-06 | Small file or folder causes client-side DoS (IFD cycles, dimension bombs, regex backtracking, huge trees) | DoS              | Cycle detection; megapixel/page caps; linear-time patterns; size and depth caps; bounded masks and strokes; LRU caches                                  | TC-145, TC-157 |
| T-07 | Hostile sidecar/DB/preset/LUT: prototype pollution, NaN/Infinity, wrong types                             | Tampering        | Hydrate onto trusted defaults; `Object.hasOwn`; finite clamping; per-kind mask validation; schema version                                               | TC-024         |
| T-08 | ReDoS in regex-based XMP/preset parsing                                                                   | DoS              | Size caps before parsing; anchored/linear patterns; no nested quantifiers; timing tests on pathological input                                           | TC-157         |
| T-09 | Model file corrupted, swapped or served from a poisoned cache                                             | Tampering        | SHA-256 manifest check before session creation; fail closed; versioned URLs. _Limit: does not protect against a fully compromised host (see T-17/T-18)_ | TC-135, TC-032 |
| T-10 | Compromised service worker persists malicious code                                                        | Elevation        | SW served `no-cache`, same-origin only, no third-party `importScripts`; recovery by deploying a self-unregistering SW; documented reset                 | TC-125, TC-127 |
| T-11 | Users stay on an old vulnerable version indefinitely                                                      | Tampering        | Update check and notice (SRS-PWA-005); an "urgent" flag is only proposed (§12.3); previous-build URL limited to N = 2 releases                          | TC-125         |
| T-12 | Malicious file/folder names: separators, reserved names, bidi override spoofing, extreme length           | Spoofing         | Names come from real directory entries; export names are kept to one path segment (§7); rendered as text. Control/bidi stripping: not implemented       | TC-157         |
| T-13 | Drag-and-drop of a huge or deeply nested folder tree                                                      | DoS              | Depth and entry caps; the scan stops with an error (§7)                                                                                                 | TC-157         |
| T-14 | Exported files leak GPS/camera identifiers unintentionally                                                | Info disclosure  | Export privacy default; warning when location present; camera info and location are separate switches (SRS-NFR-017)                                     | TC-156         |
| T-15 | Diagnostics or logs leak content or identify the user                                                     | Info disclosure  | Allow-list of fields; no file names/paths/photos/metadata; user-initiated copy only                                                                     | TC-134         |
| T-16 | Tampered `localStorage`/IndexedDB values break the app or inject data                                     | Tampering        | Validate and default on read; versioned migrations; try/catch around parse                                                                              | TC-054         |
| T-17 | CI/CD or hosting account compromise pushes malicious code                                                 | Elevation        | 2FA, protected branch, deploy by hand (no deploy token in a CI service), post-deploy verification; provenance proposed                                  | TC-158         |
| T-18 | Hosting misconfiguration (missing headers, CSP on workers, wrong MIME)                                    | Misconfiguration | Header snapshot tests; post-deploy checks; document-scoped CSP rule                                                                                     | TC-016, TC-017 |
| T-19 | Vulnerability in LibRaw/ONNX Runtime WASM                                                                 | Elevation, DoS   | Run in workers; pinned versions; CVE watch; timeouts and cancellation; crash containment                                                                | TC-104, TC-145 |
| T-20 | Homoglyph/bidi trickery in preset or collection names                                                     | Spoofing         | Names rendered as text; normalising or stripping control characters is not implemented                                                                  | TC-157         |
| T-21 | Unexpected route via the URL path                                                                         | Tampering        | Route allow-list; unknown path → Welcome                                                                                                                | TC-009         |

## 5. Standards mapping

### 5.1 OWASP ASVS 5.0 (chapters V1–V17)

ASVS 5.0 (May 2025) organises requirements in 17 chapters and three levels. Chapter numbering should be re-checked against the published text at audit time; requirement IDs are cited as `v5.0.0-<chapter>.<section>.<requirement>`.

| Chapter                                 | Applies | Level | RONA controls                                                                                                                                                                                                                                                                                                                                                                                   | Evidence       |
| --------------------------------------- | ------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| V1 Encoding and Sanitization            | Yes     | L2    | React output encoding; no unsafe sinks; regex XMP parsers, no DOM/XML parser for sidecars (no XXE)                                                                                                                                                                                                                                                                                              | TC-012, TC-157 |
| V2 Validation and Business Logic        | Yes     | L2    | Boundary validation and clamping; limits table (§7); schema validation; business rules (8 masks, history cap)                                                                                                                                                                                                                                                                                   | TC-024, TC-145 |
| V3 Web Frontend Security                | Yes     | L2    | CSP, COOP/COEP/CORP, X-Frame-Options, Permissions-Policy, Referrer-Policy, service-worker rules. _Trusted Types: planned, not yet enforced (SRS-NFR-012)_                                                                                                                                                                                                                                       | TC-016, TC-144 |
| V4 API and Web Service                  | No      | —     | No API or web service                                                                                                                                                                                                                                                                                                                                                                           | —              |
| V5 File Handling                        | Yes     | L2    | Extension/format allow-list; safe naming; decode in workers (RAW); no execution of user files; explicit size/dimension/depth/count caps before parsing untrusted formats — TIFF, XMP, LUT, presets, sidecars, masks, drag-drop (SRS-NFR-013/018, done). JPEG/PNG/WebP are decoded via the browser's own `createImageBitmap`, which enforces its own internal limits rather than a RONA-side cap | TC-145, TC-157 |
| V6 Authentication                       | No      | —     | No accounts                                                                                                                                                                                                                                                                                                                                                                                     | —              |
| V7 Session Management                   | No      | —     | No sessions or cookies                                                                                                                                                                                                                                                                                                                                                                          | —              |
| V8 Authorization                        | Limited | L1    | Filesystem access scoped to the user-granted folder; read-only fallback; permission re-request                                                                                                                                                                                                                                                                                                  | TC-028         |
| V9 Self-contained Tokens                | No      | —     | None                                                                                                                                                                                                                                                                                                                                                                                            | —              |
| V10 OAuth and OIDC                      | No      | —     | None                                                                                                                                                                                                                                                                                                                                                                                            | —              |
| V11 Cryptography                        | Limited | L1    | WebCrypto SHA-256 for model integrity; no secrets or keys stored; no custom crypto                                                                                                                                                                                                                                                                                                              | TC-135         |
| V12 Secure Communication                | Yes     | L1    | HTTPS only, HSTS; no mixed content; no third-party origins                                                                                                                                                                                                                                                                                                                                      | TC-016         |
| V13 Configuration                       | Yes     | L2    | Header and CSP snapshots (SRS-NFR-010, done); hardened build; no debug in production; dependency and build configuration controls (SRS-NFR-014, done: `bun audit`/SBOM); frozen-lockfile installs and manual `bun run verify:deploy` post-deploy checks (SRS-NFR-019, done); no automated secret scanning (not in place)                                                                        | TC-016, TC-158 |
| V14 Data Protection                     | Yes     | L2    | Data inventory, privacy defaults, no telemetry, export privacy, user-controlled deletion (§8)                                                                                                                                                                                                                                                                                                   | TC-143, TC-156 |
| V15 Secure Coding and Architecture      | Yes     | L2    | Layered architecture, boundaries, dependency policy, SBOM, safe defaults, threat-model reviews                                                                                                                                                                                                                                                                                                  | TC-005, TC-146 |
| V16 Security Logging and Error Handling | Adapted | L2    | No server logs; typed errors, fail closed, sanitised in-memory diagnostics; no sensitive data in errors                                                                                                                                                                                                                                                                                         | TC-134, TC-149 |
| V17 WebRTC                              | No      | —     | Not used                                                                                                                                                                                                                                                                                                                                                                                        | —              |

### 5.2 OWASP Top 10:2025

| Category                                   | Relevance to RONA                           | Controls                                                                                                              |
| ------------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A01 Broken Access Control                  | Local only: file permission scope           | FS Access scoped to chosen folder; read-only fallback (V8)                                                            |
| A02 Security Misconfiguration              | **High** — headers, CSP, isolation, hosting | §6; header/CSP snapshots (done, SRS-NFR-010); document-scoped CSP rule; post-deploy checks (done, SRS-NFR-019)        |
| A03 Software Supply Chain Failures         | **High** — npm, CI, WASM libs, models       | §9; lockfile, blocked scripts, `bun audit`, SBOM (all done, SRS-NFR-014). _Provenance: proposed, not yet implemented_ |
| A04 Cryptographic Failures                 | Low                                         | HTTPS/HSTS; SHA-256 via WebCrypto; nothing sensitive stored                                                           |
| A05 Injection                              | Medium — DOM XSS, hostile parse input       | Encoding, no sinks, bounded parsers (SRS-NFR-013/018, done). _Trusted Types: planned (SRS-NFR-012)_                   |
| A06 Insecure Design                        | Medium                                      | Threat model (§4), privacy by design, fail-closed rules                                                               |
| A07 Authentication Failures                | N/A                                         | —                                                                                                                     |
| A08 Software or Data Integrity Failures    | **High** — models, updates, data files      | Model manifest hashing; SW update rules; additive schema and validation; sidecar hydration                            |
| A09 Security Logging and Alerting Failures | Adapted                                     | Local diagnostics only (done); no remote alerting by design. _CSP violation listener: planned (SRS-NFR-012)_          |
| A10 Mishandling of Exceptional Conditions  | **High** — parsers, storage, GPU            | Typed errors; no silent catch; checksummed shards, recovery from `.bak`, edit journal; resource-exhaustion handling   |

### 5.3 Other references

OWASP Cheat Sheets: Content Security Policy, DOM-based XSS Prevention, HTML5 Security, Input Validation, File Upload, Third-Party JavaScript Management, NPM Security, Secure Product Design. Also: RFC 9116 (`security.txt`), CycloneDX (SBOM), SLSA-style build provenance (proposed).

## 6. Web platform hardening

### 6.1 Content-Security-Policy (document-scoped `<meta>`)

Delivered only in the HTML document (SRS-CON-002). **Never** as a site-wide header, because worker scripts inherit no CSP from the document but _do_ take their own response headers; a site-wide CSP would block LibRaw's dynamic-code glue and every RAW would silently fail.

| Directive         | Value                                              | Rationale / hardening notes                                                                                                              |
| ----------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `default-src`     | `'self'`                                           | Deny by default                                                                                                                          |
| `script-src`      | `'self' 'wasm-unsafe-eval'`                        | No inline, no `eval`; `wasm-unsafe-eval` only for WebAssembly compilation                                                                |
| `style-src`       | `'self' 'unsafe-inline'`                           | Needed for inline `style` attributes. **Evaluate** `style-src-elem 'self'` + `style-src-attr 'unsafe-inline'` to remove inline `<style>` |
| `img-src`         | `'self' blob: data:`                               | Thumbnails and previews are blobs/data URLs                                                                                              |
| `connect-src`     | `'self' ws://127.0.0.1:41173 ws://localhost:41173` | **Backbone of zero egress.** The two loopback WebSocket sources are the opt-in MCP bridge for AI agents (ADR-0047); nothing else         |
| `font-src`        | `'self'`                                           | Self-hosted Inter only                                                                                                                   |
| `worker-src`      | `'self' blob:`                                     | **Evaluate** removing `blob:` if ONNX Runtime does not need it                                                                           |
| `manifest-src`    | `'self'`                                           | —                                                                                                                                        |
| `object-src`      | `'none'`                                           | No plugins                                                                                                                               |
| `base-uri`        | `'self'`                                           | Blocks `<base>` injection                                                                                                                |
| `form-action`     | `'none'`                                           | No form posts                                                                                                                            |
| `frame-ancestors` | _(not set)_                                        | Ignored in `<meta>`; clickjacking is covered by the `X-Frame-Options: DENY` header (no header CSP with `frame-ancestors` is sent today)  |

### 6.2 Response headers (production)

| Header                                | Value                                                                                                                        | Note                                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `Cross-Origin-Opener-Policy`          | `same-origin`                                                                                                                | Required for threaded WASM; process isolation                                      |
| `Cross-Origin-Embedder-Policy`        | `require-corp`                                                                                                               | Completes isolation; all subresources are same-origin                              |
| `Cross-Origin-Resource-Policy`        | `cross-origin` (v1.3.0) → **evaluate `same-origin`**                                                                         | Tighter setting should still load own subresources; verify with the RAW smoke test |
| `X-Frame-Options`                     | `DENY`                                                                                                                       | Clickjacking                                                                       |
| `X-Content-Type-Options`              | `nosniff`                                                                                                                    | —                                                                                  |
| `Referrer-Policy`                     | `no-referrer`                                                                                                                | —                                                                                  |
| `Permissions-Policy`                  | `camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()`          | Extend as new powerful features appear                                             |
| `Strict-Transport-Security`           | `max-age=63072000; includeSubDomains; preload`                                                                               | Keep `includeSubDomains`/`preload` only if every subdomain is HTTPS-only           |
| `Cache-Control`                       | HTML, service worker, web manifest and the `/mcp` launcher: `no-cache`; hashed assets: `public, max-age=31536000, immutable` | Ensures updates propagate; prevents stale HTML with an old CSP                     |
| `Content-Security-Policy-Report-Only` | Documents only (`/`, `/index.html`, `/welcome`, `/p/**`), Trusted Types trial (below)                                        | Not on `**`: workers would report their own internals; `<meta>` cannot carry it    |

Target: **A/A+ on an HTTP-header scanner** (for example Mozilla Observatory) for the production origin, checked at release.

### 6.3 Trusted Types (REQ-SEC-003, SRS-NFR-012) — trialled, report-only, not yet enforced

`Content-Security-Policy-Report-Only: require-trusted-types-for 'script'` is live on the HTML document only (`documentHeaders`; `/`, `/index.html`, `/welcome` and `/p/**` in `firebase.json`, the SPA fallback location in the Dockerfile's nginx; `text/html` responses in dev/preview) — always report-only, never blocking. It is deliberately not sent on worker scripts: a worker takes the policy from its own response, and no page policy can reach inside it, so LibRaw's Emscripten glue (`new Function` in its worker) reported noise in Safari that no code change could address. A `securitypolicyviolation` listener (`src/shared/helpers/trusted-types-report.helpers.ts`) feeds the diagnostics ring buffer, the same one "Copy diagnostics" already reads (no reporting endpoint, by design).

**Finding** (`e2e/pwa/trusted-types-trial.spec.ts`, run against a real RAW file through LibRaw decode + an ONNX Runtime Auto-Enhance inference): **neither library's own WASM/Emscripten glue trips the directive.** `require-trusted-types-for 'script'` gates DOM script sinks — `<script>` src, `Worker`/`ServiceWorker` construction, `innerHTML` — not WASM instantiation or `new Function`/`eval`, which are `script-src 'wasm-unsafe-eval'`'s concern and already permitted there. What _does_ violate, every run: the app's own `Worker` constructor call (the decode/render worker pool RAW decode routes through) and `navigator.serviceWorker.register()` (from `vite-plugin-pwa`'s `registerSW()`) — both take a same-origin, build-hashed, versioned asset URL, never a user-controlled string.

Safari (which ships Trusted Types) reported more on the page itself: exifreader's XMP parsing (`DOMParser.parseFromString`, TrustedHTML) and the WASM glue's `Function`/`eval` (TrustedScript), besides the script URLs above.

**Default policy** (`src/app/services/trusted-types-policy.service.ts`, installed first thing in `main.tsx`): script URLs only when same-origin http(s) or a `blob:` minted by this origin; HTML only for the `DOMParser parseFromString` sink; script only for the `Function`/`eval` sinks. Anything else returns `null` and is still reported, so a new sink shows up as before. With it, the trial test expects **zero** violations (Chromium), and a Safari/WebKit run of RAW + JPEG import records none either. The header stays report-only; enforcing is now a one-line change to the `<meta>` CSP once the policy has run in production for a release. Safari additionally logs that a report-only policy without `report-to` "will have no effect" — expected, since reports go to the in-app diagnostics buffer, not an endpoint.

_Residual risk:_ dedicated workers take their own headers and are outside the document CSP; their code is same-origin, hashed and versioned, and no user-controlled string reaches dynamic-code paths.

### 6.4 Service worker security

Scope `/`; served `no-cache`; no `importScripts` from other origins; precache limited to build output; runtime caches limited to ONNX Runtime's `.mjs` and `*.wasm` (the AI models are not handled by the worker, §9.3); no caching of arbitrary cross-origin requests (none exist). **Recovery:** ship a self-unregistering SW plus documented "reset app data" steps if a bad SW is ever deployed. Updates follow SRS-PWA-002 (never mid-edit), except the urgent path in §12.

### 6.5 XSS controls

React auto-escapes; the forbidden sinks (`innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`) do not appear in app code (SRS-ARC-015); no dedicated lint rule enforces this today (only `react/no-danger-with-children`), so it is held by review and by the Trusted Types report-only trial. Every user-controlled string (file names, EXIF, keywords, names, watermark text) is data, rendered as text; control and bidi override characters are not stripped. No user string builds a URL, selector or `RegExp` without escaping.

## 7. Untrusted input handling and resource limits

Every decoder/parser **fails closed** (bounded work, then a clean error) — never hangs, never allocates from unvalidated size fields (SRS-NFR-013, SRS-NFR-018).

| Input                       | Validation and limits                                                                                                                                                                     | Failure behaviour                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Image (JPEG/PNG/WebP/…)     | Decoded by the browser's `createImageBitmap`, which enforces its own limits; no RONA-side dimension or file-size cap                                                                      | Skip file with reason                                                                   |
| HEIC/HEIF                   | Native decode first; otherwise libheif-js (ADR-0019); primary image only; ≤ 512 MP from declared size before allocation                                                                   | `UnsupportedFormat`; batch continues                                                    |
| TIFF                        | IFD chain pre-scan with visited-offset set; ≤ 64 IFDs; bounds check per read; largest page chosen from declared dimensions; ≤ 512 MP; decode only that page                               | Import error; batch continues                                                           |
| RAW                         | LibRaw in a worker; timeouts and cancel; crash contained to the worker, then the embedded preview is tried; no input size cap                                                             | `UnsupportedFormatError`                                                                |
| JPEG XL / JPEG 2000         | RONA's WASM decoders in a worker that ends after the job (120 s timeout); declared size ≤ 512 MP checked before allocation; truncated data refused; the instance is dropped after a crash | `UnsupportedFormat`; batch continues                                                    |
| DNG / GPR expansion         | Every IFD offset, count and tile range bounds-checked; ≤ 1024 entries, ≤ 512 MP, ≤ 1 GB of raw data; a tile's size must match the tags; in the fuzz suite                                 | The camera's embedded JPEG is used, with a notice                                       |
| EXIF / metadata             | Read by exifreader, only the tags the app uses; GPS parsed to finite numbers                                                                                                              | Field ignored                                                                           |
| XMP / sidecar XML           | Size cap ≤ 1 MB; **no DOM/XML parser** (no XXE/entity expansion); regexes are linear-time (no nested quantifiers); re-emit only whitelisted balanced `rdf:` containers, else escape       | Ignore unmodelled keys                                                                  |
| `.lrtemplate`               | Size cap ≤ 1 MB; **custom safe parser** (never `eval`/`Function`), no recursion: braces are counted and flat key/value pairs read                                                         | Import rejected with reason                                                             |
| Preset / export-preset JSON | Size cap ≤ 5 MB; depth ≤ 16; merge onto trusted defaults; `Object.hasOwn`; numbers finite-coerced and clamped                                                                             | Invalid fields dropped                                                                  |
| LUT `.cube` / `.3dl`        | Size cap ≤ 16 MB; cube size ≤ 65; each value parsed finite; header validated                                                                                                              | Import rejected                                                                         |
| Project DB / shards         | No file-size cap; schema version check; hydrate per record; above 1,000 photos, shards whose SHA-256 the index lists. `VITE_MAX_CATALOG_SIZE` limits importing, not opening               | Recover from `.bak`; photos no copy of which can be read, or a newer schema → read-only |
| Masks / strokes             | ≤ 8 masks/image; ≤ 4,000 strokes/mask; ≤ 50,000 points/stroke; unknown kinds dropped; geometry finite-guarded                                                                             | Mask dropped                                                                            |
| Watermark image             | ≤ 5 MB (`MAX_LOGO_BYTES`); no dimension/megapixel cap — decoded straight to `createImageBitmap`                                                                                           | Rejected                                                                                |
| Drag-and-drop trees         | Depth ≤ 32; entries ≤ 50,000 per drop                                                                                                                                                     | Stop and report                                                                         |
| File / folder names         | Real directory entries only; export names are kept to one segment (`/`, `\` and NUL become `_`, never `.` or `..`); other invalid names are left to the file system API to refuse         | Renamed safely                                                                          |
| `localStorage` prefs        | `try/catch` JSON parse; schema-validate; unknown/invalid → defaults; versioned migration                                                                                                  | Defaults                                                                                |
| URL path                    | Route allow-list (`app/router`)                                                                                                                                                           | Welcome                                                                                 |

**ReDoS rule:** patterns applied to untrusted text must be linear-time (no nested or overlapping quantifiers), run only after the size cap, and have a timing test on pathological input (TC-157).

## 8. Data protection and privacy

### 8.1 Data inventory

| Data                     | Where                                        | Leaves device?                    | Retention / control                                                                                                                 |
| ------------------------ | -------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Original photos          | User's folder or OPFS copy                   | No                                | User-controlled; "Delete from disk" requires confirmation. A photo added to a folder project from outside is copied into the folder |
| Thumbnails, previews     | OPFS / IndexedDB / project folder            | No                                | Removed with the project                                                                                                            |
| Edits, history, presets  | Project DB and sidecars                      | No (unless the user shares files) | User-controlled                                                                                                                     |
| Preferences              | `localStorage`                               | No                                | Removed with the browser's site data                                                                                                |
| Models, WASM, shell      | Cache Storage                                | No                                | Versioned; cleared with the browser's site data                                                                                     |
| Edit journal             | IndexedDB `rona-journal`                     | No                                | Finished edits not yet in a verified save; dropped after the save, replayed on the next open after a crash                          |
| Backups, conflict copies | Beside the project database                  | No                                | `.bak`, pre-migration, other-device and conflict copies of the project                                                              |
| Shared catalog           | `.creative-suite.json` in the project folder | No                                | Read and written by the suite apps                                                                                                  |
| Diagnostics              | Memory only until the user copies            | No                                | Ephemeral                                                                                                                           |
| MCP bridge calls         | Loopback WebSocket (`127.0.0.1`)             | Not off the machine by RONA       | Opt-in switch in Settings ▸ MCP; off by default                                                                                     |
| Analytics / telemetry    | **None**                                     | —                                 | Not implemented (A-11)                                                                                                              |

### 8.2 Privacy controls

- **No telemetry and no third-party requests** (fonts self-hosted, models same-origin).
- **Export privacy (REQ-SEC-008, SRS-NFR-017):** the default export **omits location data**; when a photo contains GPS and the user chooses to include it, the dialog shows an explicit warning. Copyright is always written; camera info (camera, lens, exposure, date) and location are independent switches, so either can be left out on its own. This is a behaviour change from v1.3.0 and needs owner confirmation (Q-18).
- **Diagnostics allow-list:** app version and commit, browser and platform, GPU backend and renderer, CPU cores and memory, cross-origin-isolation status, storage estimate, locale, names of non-default preferences, recent sanitised errors, export and import timings. No file names, paths, photo data or metadata (SRS-FTR-040).
- **Deletion:** projects are deleted from the recent list on Welcome; everything else is removed with the browser's site data (there is no in-app _Clear app data_ action). Deleting never touches files in the user's own folder unless the user confirms "Delete from disk".
- **Privacy statement** in About (EN/ID): what stays on the device, what is stored, how to erase it.
- `robots.txt` disallows all crawlers; `Referrer-Policy: no-referrer`.

## 9. Supply chain and CI/CD security

OWASP Top 10:2025 ranks software supply chain failures third; this is the area with the highest real-world incidence, so RONA treats it as a first-class program.

### 9.1 Dependency policy

| Rule                                                                                                                                                                                            | Enforcement                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A dependency needs an ADR: need, alternatives (incl. platform APIs), size, maintenance activity, licence, security history                                                                      | PR checklist, ADR                        |
| **Forbidden:** `radix-ui`, `@radix-ui/*`, `@tanstack/*`, `reka-ui` (owner decision) and unmaintained packages                                                                                   | `bun run check:deps` (SRS-ARC-013)       |
| Exact/locked versions; lockfile committed; installs use `--frozen-lockfile`                                                                                                                     | `Dockerfile`, review                     |
| **Lifecycle scripts blocked**: bun runs a dependency's install script only when `trustedDependencies` in `package.json` lists it (only `lefthook`, for the git hook)                            | `package.json`                           |
| **Delay adoption of brand-new releases** (cool-down) using the package manager's minimum-release-age setting where available, or the update bot's delay; verify support in the bun version used | Not configured (no update bot)           |
| `bun audit` before a release (no high/critical in production dependencies)                                                                                                                      | By hand (SRS-NFR-014)                    |
| SBOM (CycloneDX) generated per release and attached                                                                                                                                             | By hand: `bun run sbom` (SRS-NFR-014)    |
| Review lockfile diffs for new packages and new install scripts                                                                                                                                  | PR checklist                             |
| Native-like code (LibRaw WASM, ONNX Runtime): pinned versions, monthly CVE review, no unmaintained forks                                                                                        | Calendar item + ADR                      |
| Licences checked (CC-BY-4.0 attribution for the denoise model retained)                                                                                                                         | `bun run check:models`, `NOTICE`, TC-148 |

### 9.2 Build hardening (solo maintainer, no CI service)

There is no CI service configured for this repo (PRD A-15): every gate (`bun run ci`, the
slower suites, `bun audit`/`bun run sbom`) runs locally, on demand, before a commit or a release —
none of it runs automatically on push/PR, and no secret scanner runs anywhere (there is no
pre-commit secret scan either; see `lefthook.yml`). The controls below apply regardless of CI:

| Control                                                                                                                                                 | Why                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Deploy by hand from a local checkout of the protected branch; no stored long-lived deploy token in any CI service                                       | Stolen deploy token        |
| Branch protection on `main`                                                                                                                             | Unauthorised changes       |
| 2FA on hosting, registry, repository and email accounts; recovery codes stored offline                                                                  | Account takeover           |
| `bun run verify:deploy <url>` (headers, isolation, model hashes) and the `deploy` Playwright project (`DEPLOY_URL=<url>`, RAW smoke) after every deploy | Misconfiguration/tampering |

A secret scanner (e.g. gitleaks), signed commits and tags, and automated CI hardening (pinned actions, least-privilege
tokens, required checks) are not currently in place — flagged here rather than claimed.

### 9.3 Model and asset integrity

The model manifest (`src/core/ai/model-manifest.data.json`, read through `src/core/ai/helpers/model-manifest.helpers.ts` and embedded into the build itself, not fetched separately) lists SHA-256 for every model; the loader verifies size and hash after a download and on every load from the device, before creating a session (SRS-FTR-050/051). The device keeps one checked copy of each model in Cache Storage (`rona-models`, ADR-0058). This defends against corruption, partial cache poisoning and version mix-ups. It does **not** defend against a fully compromised host that can also change the source before build — that risk is addressed by hosting/CI account security (§9.2) and provenance.

## 10. Secure development lifecycle

| Practice                     | Detail                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Threat-model review triggers | New file format or parser, new dependency, new browser API, change to CSP/headers/service worker/persistence, any new outbound request (should be none)                                        |
| Security requirements in PRs | Security section of the PR checklist (doc 06 Appendix B): bounded input, no egress, no unsafe sink, no new dependency without ADR                                                              |
| Static analysis              | oxlint (`jsx-a11y`, `react/jsx-no-target-blank`, `rona/*` boundary rules), TypeScript strictness, local SonarQube (`bun run sonar`); Semgrep OSS rules and CodeQL are proposed, not configured |
| Secure defaults              | Export privacy, read-only on unknown schema, fail-closed integrity checks                                                                                                                      |
| Code review                  | Solo project: the developer self-reviews with the checklist and `bun run ci` acts as independent reviewer; **an external security review before the v2 launch is recommended**                 |
| Knowledge                    | Keep the gotchas list (SRS-CON) and this document current                                                                                                                                      |

## 11. Security testing plan

| Area                        | Test                                                                                                                                  | TC                     | Phase |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----- |
| Zero egress                 | Record all requests during import → edit → export → AI; fail on non-same-origin or non-static                                         | TC-143                 | R2    |
| CSP and headers             | Snapshot the built CSP `<meta>`; assert no site-wide CSP header; compare `firebase.json` with build headers; scanner grade at release | TC-016                 | All   |
| Isolation and RAW           | Post-deploy: `crossOriginIsolated === true` and RAW decode in a worker                                                                | TC-017                 | All   |
| Hostile files               | Truncated/cyclic TIFF, dimension bombs, oversized LUT, malformed XMP/preset, prototype-pollution JSON, NaN/Infinity, wrong types      | TC-024, TC-145         | R3    |
| ReDoS and limits            | Pathological XMP/preset/LUT strings and huge drag-drop trees complete within time and memory bounds                                   | TC-157                 | R3    |
| XSS payload corpus          | Names/EXIF/keywords/watermark text such as `<img src=x onerror=…>`, `"><svg/onload=…>`, bidi controls render as inert text            | TC-012, TC-157         | R2    |
| Unsafe sinks                | Review of `src/` for forbidden sinks; Trusted Types trial (no lint rule is configured)                                                | TC-012                 | All   |
| Dependency and supply chain | Forbidden-dependency guard; `bun audit`; SBOM; frozen install with blocked scripts                                                    | TC-005, TC-146, TC-158 | R4    |
| Model integrity             | Tampered model → unavailable, heuristic fallback, message                                                                             | TC-032, TC-135         | R4    |
| Service worker              | Update never mid-edit; cache cleanup; recovery SW documented                                                                          | TC-125, TC-127         | R2    |
| Export privacy              | GPS omitted by default; warning shown; camera info and location are independent switches                                              | TC-156                 | R4    |
| Diagnostics                 | Only allow-listed fields; no network                                                                                                  | TC-134                 | R4    |
| Trusted Types               | Report-only run reviewed; compatibility documented                                                                                    | TC-144                 | R4    |

An **external review or penetration test** (input handling, headers, service worker, supply chain) is recommended once before launch; findings are tracked as defects (S1/S2 block release).

## 12. Incident response, urgent updates and disclosure

### 12.1 Severity and response targets (proposal)

| Severity | Example                                                               | Target                                               |
| -------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| Critical | Egress of user content; remote code execution path; malicious release | Contain within 24 h (rollback/kill-switch), fix ASAP |
| High     | Exploitable parser DoS; header regression breaking isolation          | Fix within 7 days                                    |
| Medium   | Limited-impact input bug; hardening gap                               | Fix within 30 days                                   |
| Low      | Hardening suggestion                                                  | Backlog                                              |

### 12.2 Response steps

Triage and reproduce → **contain** (roll back to the previous build URL, or deploy the self-unregistering SW/kill-switch if the SW is affected) → fix with a regression test → verify (post-deploy checks) → release with notes (and the urgent prompt when warranted) → post-mortem (root cause, control added, docs updated).

### 12.3 Urgent update mechanism (proposal)

`version.json` carries `version`, `commit`, and optional `urgent: true` / `minSupported`. On load and periodically, the app compares versions; for an urgent security update it shows a **prominent, non-blocking prompt** ("Update now") that saves state and reloads — still user-confirmed and never mid-drag. Normal updates keep the "apply on next project open" rule (SRS-PWA-002).

### 12.4 Vulnerability disclosure

Published: the policy page `public/security/index.html` (served at `/security`, English and Indonesian) and `public/.well-known/security.txt` (RFC 9116: `Contact`, `Expires`, `Preferred-Languages: en, id`, `Canonical`, `Policy`). Both are outside the SPA: the service worker skips them (`navigateFallbackDenylist`) and nginx serves a folder's `index.html` without a redirect. Private reporting through the repository's security-advisory feature or a dedicated email. Acknowledge within 3 days; coordinate disclosure after a fix ships. No bug-bounty program (v1.3.0 stance).

## 13. Security requirements and release acceptance

| ID       | Requirement (summary)                                                              | REQ / SRS                                 | Test                   |
| -------- | ---------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------- |
| SEC-R-01 | Zero egress                                                                        | REQ-SEC-007, SRS-NFR-011                  | TC-143                 |
| SEC-R-02 | CSP document-scoped, exact snapshot; isolation and other headers present           | REQ-SEC-001, SRS-CON-002/003, SRS-NFR-010 | TC-016, TC-017         |
| SEC-R-03 | ASVS 5.0 L1/L2 map with not-applicable list                                        | REQ-SEC-002, SRS-NFR-015                  | TC-147                 |
| SEC-R-04 | Trusted Types trial (report-only)                                                  | REQ-SEC-003, SRS-NFR-012                  | TC-144                 |
| SEC-R-05 | Model integrity fail-closed                                                        | REQ-SEC-004, SRS-FTR-051                  | TC-135, TC-032         |
| SEC-R-06 | Supply chain: lockfile, blocked scripts, audit, SBOM, forbidden list, CI hardening | REQ-SEC-005, SRS-ARC-013, SRS-NFR-014/019 | TC-005, TC-146, TC-158 |
| SEC-R-07 | Bounded parsers, fuzz/property tests, ReDoS and drag-drop limits                   | REQ-SEC-006, SRS-NFR-013/018              | TC-145, TC-157         |
| SEC-R-08 | Export privacy default and warning                                                 | REQ-SEC-008, SRS-NFR-017                  | TC-156                 |

**Release security checklist**

- [ ] All SEC-R tests green; no open S1/S2 security defect.
- [ ] CSP `<meta>` equals snapshot; no site-wide CSP header; header set matches hosting config.
- [ ] `crossOriginIsolated === true` and RAW decode verified on the deployed origin.
- [ ] `bun audit` clean (prod); SBOM attached; lockfile diff reviewed; no new install scripts.
- [ ] Model hashes match manifest; attributions present.
- [ ] Zero-egress test green on the release build.
- [ ] Scanner grade recorded; `security.txt` current (not expired).
- [ ] External review findings closed or accepted (see §14).

## 14. Residual risks (accepted or tracked)

| Risk                                                                                               | Rating | Treatment                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Zero-days in browser engines or in LibRaw/ONNX WASM                                                | Medium | Isolation in workers, timeouts, pinned versions, CVE watch; cannot be eliminated                                                 |
| Worker scripts are not covered by the document CSP / Trusted Types                                 | Low    | Same-origin, hashed, versioned; no user string reaches dynamic-code paths                                                        |
| Host or CI compromise can replace code and manifests together                                      | Medium | Account hardening, provenance, post-deploy checks, external review                                                               |
| Users can share files or exports containing private data by choice                                 | Low    | Export privacy default and warning; user responsibility beyond that                                                              |
| Solo maintainer (no independent human review)                                                      | Medium | `bun run ci` as reviewer, checklists, external review before launch                                                              |
| Without a secure context (plain HTTP) there are no cross-tab locks and no shard checksums          | Low    | Serve over HTTPS (§6.2); the version check on save and the JSON backups still apply                                              |
| `style-src 'unsafe-inline'`                                                                        | Low    | Evaluate `style-src-elem`/`style-src-attr` split (§6.1)                                                                          |
| MCP bridge port taken by another local process (MCP-1)                                             | Low    | See "Audit 2026-11-29" below: needs local code execution as a user on the same machine; accepted                                 |
| The MCP launcher runs code downloaded from the app's origin (`npx -y <origin>/mcp`) on every start | Low    | Needs the app's host to be compromised (same trust as the app code itself); https only (or loopback http); accepted by the owner |
| A project folder's `.rona-db.json` or catalog is untrusted input                                   | Low    | Shape checks, `safeName`, path rules (see audit); the browser refuses `..` in handle names                                       |
| WebKit/iOS: no folder picker, so OPFS projects only (no shared catalog with the other apps)        | Info   | Platform limit, documented in README "Browser support"                                                                           |

### Audit 2026-11-29 (E5-6, solo, focused: folder access, MCP bridge, headers, untrusted input, secrets, dependencies)

| #     | Area            | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Severity              | Status                                                                                                                                                                                 |
| ----- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP-1 | Bridge          | The tab connects to `ws://127.0.0.1:<port>` and runs the calls it gets; it cannot tell the real MCP server from another local process that bound the port first (no pairing code). Reach: a process on the same machine, as any user, while the switch is on; the same attacker can already read the project folder. Calls are limited to the ten tools, validated, undoable and audited. The confirmation for replacing files or resetting edits is asked by the real server (elicitation), so an impostor could pass `allow_overwrite` itself: the damage stays bounded to exports into the project folder and to edits the history can undo. | Low (judged not high) | Accepted. If the threat model grows to shared machines, add a pairing code shown in Settings and sent in `hello` (needs a decision).                                                   |
| MCP-2 | Bridge          | The tab did not limit the size of a server frame, accepted binary frames and queued any number of calls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Low                   | Fixed: frames over 8 MiB or not text are dropped, more than 20 waiting calls are answered `BUSY` (tests in `mcp-bridge-client.test.ts`). The server already refused frames over 8 MiB. |
| MCP-3 | Bridge          | Origin allowlist (own origins only, a client without `Origin` is refused), one tab (4001), `127.0.0.1` only, tool params validated on both sides, audit log of params shortened with no file contents (`compactParams`).                                                                                                                                                                                                                                                                                                                                                                                                                        | Info                  | Verified, no change.                                                                                                                                                                   |
| FS-1  | Export          | `folder` param accepted empty segments (`a//b`, `a/`). The File System Access API would throw, but the check is the contract.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Low                   | Fixed: `isSafeRelativePath` rejects empty segments (test). Absolute, `..`, `.`, backslash, drive letters and NUL were already refused.                                                 |
| FS-2  | Export          | `buildFileName` used the photo's file name from the project database as is; a crafted `.rona-db.json` could carry `../x` into the name.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Low                   | Fixed: separators and NUL become `_`, `.`/`..` never stand alone (test). Handle APIs already reject such names.                                                                        |
| FS-3  | Folder access   | Overwrite rules: an export that would replace a file is planned first (`overwrites`) and refused unless the person confirmed (elicitation; a client that cannot ask means `DENIED`); `next_to_original` uses the `-edit` suffix. An original is never replaced, from the dialog or the bridge: the export gets a number. Stored handles are re-checked with `ensureHandlePermission` before a write from a click; a bridge write without a gesture fails if the permission lapsed instead of prompting.                                                                                                                                         | Info                  | Verified, no change.                                                                                                                                                                   |
| IN-1  | Untrusted input | Catalog: shape-checked by `catalogStatus` (corrupt or newer schema is never written); paths are only compared or read through handle lookups. DB: loaded as the user's own data, fields not shape-checked beyond migrations. XMP/sidecars: parsed with regexes (image metadata with exifreader), no `innerHTML`, `eval` or `dangerouslySetInnerHTML` in app code.                                                                                                                                                                                                                                                                               | Low                   | Accepted; the browser sandbox and handle rules bound the damage.                                                                                                                       |
| HDR-1 | Headers         | CSP is a `<meta>` (no `frame-ancestors`; `X-Frame-Options: DENY` covers it), `connect-src` allows only the default bridge port 41173 in production, `style-src 'unsafe-inline'` stays (see above). `firebase.json`, `security-headers.config.ts` and the Dockerfile's nginx send the same cross-origin isolation, nosniff, no-referrer and Permissions-Policy headers; HSTS is sent by Firebase only (nginx sits behind a TLS proxy).                                                                                                                                                                                                           | Info                  | Verified. A custom bridge port works in dev only.                                                                                                                                      |
| SEC-1 | Secrets         | No secrets in the repository (`.env.example` only has non-secret defaults; `SONAR_TOKEN` lives in the untracked `.env`); `localStorage` holds settings only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Info                  | Verified.                                                                                                                                                                              |
| DEP-1 | Dependencies    | `bun audit`: no known vulnerabilities (2026-11-29).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Info                  | Clean.                                                                                                                                                                                 |

## Appendix A — Reference header configuration (Firebase Hosting, illustrative)

```json
{
  "hosting": {
    "headers": [
      {
        "source": "**",
        "headers": [
          { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
          { "key": "Cross-Origin-Embedder-Policy", "value": "require-corp" },
          { "key": "Cross-Origin-Resource-Policy", "value": "cross-origin" },
          { "key": "X-Frame-Options", "value": "DENY" },
          { "key": "X-Content-Type-Options", "value": "nosniff" },
          { "key": "Referrer-Policy", "value": "no-referrer" },
          {
            "key": "Permissions-Policy",
            "value": "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()"
          },
          { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" }
        ]
      },
      { "source": "/index.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
      { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
      {
        "source": "/assets/**",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
      }
    ]
  }
}
```

There is intentionally **no** `Content-Security-Policy` entry under `**`. The report-only Trusted Types header is added only for documents (`/`, `/index.html`, `/welcome`, `/p/**`), and `/mcp` (the packed MCP server) is served `no-cache`; see the repository's `firebase.json` for the real file. File names above are examples; confirm them against the built output.

## Appendix B — `SECURITY.md` and `security.txt` (templates)

```
# Security policy
Please report vulnerabilities privately (repository security advisory or the contact below).
We acknowledge within 3 days and coordinate disclosure after a fix ships.
Scope: the RONA web app and its hosting configuration. Out of scope: social engineering, physical attacks.
```

```
Contact: mailto:workofjar@gmail.com
Expires: 2027-09-19T00:00:00Z
Preferred-Languages: en, id
Policy: https://rona.frama.my.id/security
```

## Appendix C — install hardening (bun 1.4)

```jsonc
// package.json: only the dependencies listed here may run an install script
"trustedDependencies": [
  "lefthook" // installs the git pre-commit hook
]
// esbuild, exifreader and protobufjs stay blocked: their prebuilt binaries come from optional packages
```

Security pins for transitive dependencies are the `overrides` in `package.json`. The Docker build installs with
`bun install --frozen-lockfile`; there is no CI service (§9.2).

## Appendix D — Revision history

| Version | Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft; ASVS 5.0 and Top 10:2025 mapping; threat model; supply-chain program; new REQ-SEC-008 and SRS-NFR-017…019                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 0.2     | 2026-09-23 | P4 review (SRS-NFR-015, TC-147): §5.1/5.2 checked against the shipped codebase, not just the plan. Corrected three rows that named a control as already present when it is still planned — Trusted Types (V3, A05), post-deploy checks (V13, A02), build provenance (A03) — each now cites its tracking NFR. Confirmed done: CSP/header snapshot (NFR-010), input caps (NFR-013/018), audit + SBOM (NFR-014). No new "not applicable" rows were needed — the existing list (V4/V6/V7/V9/V10/V17, A07) still holds with no backend added. |
| 0.3     | 2026-09-23 | §6.3 Trusted Types trialled (SRS-NFR-012, TC-144): report-only header live everywhere, violations feed diagnostics, e2e trial run against real LibRaw RAW decode + ONNX Auto-Enhance. Finding: neither library's WASM glue violates; only the app's own `Worker` construction and `navigator.serviceWorker.register()` do, both same-origin/hashed. Enforcement deferred pending one narrowly-scoped `createScriptURL` policy.                                                                                                           |
| 0.4     | 2026-09-23 | CI/CD hardening completed (SRS-NFR-019, TC-158): secret scanning (gitleaks) on every push/PR; canary deploy now gated to the protected branch and runs post-deploy verification (`scripts/verify-deployment.ts` for headers/isolation/model hashes, a Playwright RAW-decode smoke against the live URL). V13/A02 updated from "planned" to done.                                                                                                                                                                                         |
| 0.5     | 2026-09-24 | §6.3: Trusted Types default policy (`src/app/services/trusted-types-policy.service.ts`) narrowed by sink — same-origin script URLs, `DOMParser` HTML, WASM-glue `Function`/`eval` — after Safari reported the page's script URLs, XMP parsing and glue code. Report-Only header scoped to documents (`/`, `/index.html`), no longer sent to workers. Trial test now expects zero violations. Still report-only.                                                                                                                          |
| 0.6     | 2026-11-29 | Audit E5-6 (§14 "Audit 2026-11-29"): MCP bridge (then described as the Claude Code bridge), folder access, export paths, headers, untrusted input, secrets, `bun audit`. Fixed MCP-2, FS-1, FS-2; MCP-1 (no pairing code) accepted as Low.                                                                                                                                                                                                                                                                                               |
| 0.7     | 2026-12-13 | Brought in line with the code: the bridge is described as an MCP bridge for any AI agent (ADR-0047); documents-only Trusted Types header list (`/welcome`, `/p/**`); `frame-ancestors`, forbidden-sink and static-analysis rows state what is actually configured; routes are paths, not hashes; `pnpm-workspace.yaml` build-script list.                                                                                                                                                                                                |
| 0.8     | 2026-12-16 | Brought in line with the code: edit journal, shard checksums, backups and conflict copies, one checked copy per model, service-worker caches; input limits, name handling, deletion and supply-chain rows state what is actually enforced.                                                                                                                                                                                                                                                                                               |
