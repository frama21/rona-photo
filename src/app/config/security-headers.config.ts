/**
 * Content-Security-Policy and the shared dev/preview/production security headers (SRS-NFR-010,
 * Security.md §6). Lives under `src/` (not inline in `vite.config.ts`) so a test can import it
 * without pulling `vite.config.ts` — a `composite` TS project outside `tsconfig.app.json`'s
 * `include` — into `src`'s type-check graph. `vite.config.ts` imports this file, not the other way
 * around: kept dependency-free (no `@/shared/*` imports) since Vite loads its config before its own
 * `import.meta.env` is necessarily ready.
 */

/**
 * TDD §13.2. Injected into the built index.html and sent as a header by `vite preview` — a static
 * bundle has no server of its own, so the meta tag is what actually travels to production.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  // MCP bridge for AI agents (ADR-0047): the loopback WebSocket of the opt-in MCP server, nothing else leaves the device.
  "connect-src 'self' ws://127.0.0.1:41173 ws://localhost:41173",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
  // Note: `frame-ancestors` is intentionally omitted — it is ignored (with a console warning) when
  // the CSP is delivered via <meta>, which is our primary mechanism. Clickjacking is covered by the
  // X-Frame-Options header below.
].join("; ")

// COOP/COEP headers are required for WASM + SharedArrayBuffer (TDD §10.3)
const crossOriginIsolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "cross-origin"
}

/**
 * Trusted Types report-only trial (SRS-NFR-012). Report-Only never blocks anything — it only makes
 * the browser fire a `securitypolicyviolation` event — so, unlike the enforced CSP, it is safe to
 * send on every response (including workers) with no risk to LibRaw/ONNX Runtime. Delivered as a
 * header only: `<meta>` cannot carry `Content-Security-Policy-Report-Only` at all (spec limitation),
 * which is also why this can't join the `<meta>`-delivered `CONTENT_SECURITY_POLICY` above.
 */
export const TRUSTED_TYPES_REPORT_ONLY = "require-trusted-types-for 'script'"

// Dev/preview security headers. These MIRROR the production "**" headers block in firebase.json —
// keep the two in sync. (They can't share a source: this object feeds the Vite dev/preview server,
// firebase.json feeds the production host.)
export const securityHeaders = {
  ...crossOriginIsolationHeaders,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // Header-delivered clickjacking protection (the CSP <meta> cannot carry frame-ancestors); a
  // production host should send this too.
  "X-Frame-Options": "DENY",
  // Deny powerful features this editor never uses, so a compromised dependency can't reach them
  // (defense-in-depth; browsing-topics=() opts out of Topics).
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()"
}

/**
 * Headers for the HTML document only (`/`, `/index.html`; `text/html` in dev/preview). The Trusted Types trial is
 * about DOM sinks in the page, where the default policy (src/app/services/trusted-types-policy.service.ts) covers them. Sent on
 * worker scripts too, it made every worker report its own internals - e.g. LibRaw's Emscripten glue calling
 * `new Function` inside its worker, which no page policy can reach - as console noise in Safari.
 */
export const documentHeaders = {
  "Content-Security-Policy-Report-Only": TRUSTED_TYPES_REPORT_ONLY
}
