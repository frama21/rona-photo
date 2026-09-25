/**
 * Trusted Types default policy (SRS-NFR-012, Security.md §6.3).
 *
 * The report-only trial found that every violation comes from LUMEN's own loading machinery or from
 * third-party glue it cannot wrap: `new Worker` / `serviceWorker.register` (LibRaw, ONNX Runtime,
 * vite-plugin-pwa), `new Function` / `eval` in the Emscripten WASM glue, and exifreader parsing XMP with
 * `DOMParser.parseFromString`. A *default* policy is the only way to cover call sites inside libraries,
 * so it is narrowed by sink instead:
 *
 * - script URLs: same-origin http(s) only, or `blob:` URLs minted by this origin (workers);
 * - HTML: only `DOMParser.parseFromString` - XML/XMP parsing, which builds an inert document;
 * - script: only `Function` / `eval` - the WASM glue's code generation, never user input.
 *
 * Everything else returns `null`, which the browser treats as "no trusted value" and reports - so a new,
 * unexpected sink still shows up exactly as before. The header stays report-only; this is the step the
 * trial planned before enforcing.
 */

/** Sink names as passed by the browser to a default policy (Trusted Types spec). */
export const HTML_SINKS = new Set(["DOMParser parseFromString"])

export const SCRIPT_SINKS = new Set(["Function", "eval"])
