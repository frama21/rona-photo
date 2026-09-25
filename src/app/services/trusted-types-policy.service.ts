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
const HTML_SINKS = new Set(["DOMParser parseFromString"])
const SCRIPT_SINKS = new Set(["Function", "eval"])

/**
 * Whether a script URL may be trusted: same-origin http(s), or a `blob:` URL minted by this origin.
 * @param value - The URL as passed to the sink.
 * @param origin - This page's origin.
 * @returns True when the URL is allowed.
 */
export function allowScriptURL(value: string, origin: string): boolean {
  try {
    const url = new URL(value, origin)
    if (url.protocol === "blob:") return new URL(url.pathname).origin === origin
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === origin
  } catch {
    return false
  }
}

/**
 * Unknown sink (a browser that does not pass one): allowed, since the header is report-only anyway.
 * @param sinks - The sink names this rule allows.
 * @param sink - The sink the browser reported, if any.
 * @returns True when the value may pass.
 */
const sinkAllowed = (sinks: Set<string>, sink: string | undefined): boolean => !sink || sinks.has(sink)

interface PolicyFactory {
  createPolicy: (
    name: string,
    rules: {
      createHTML?: (input: string, type?: string, sink?: string) => string | null
      createScript?: (input: string, type?: string, sink?: string) => string | null
      createScriptURL?: (input: string, type?: string, sink?: string) => string | null
    }
  ) => unknown
}

/** Call once, before anything creates a worker or parses XMP. No-op where Trusted Types is unsupported. */
export function installTrustedTypesPolicy(): void {
  const factory = (globalThis as { trustedTypes?: PolicyFactory }).trustedTypes
  if (!factory) return
  const origin = globalThis.location.origin
  try {
    factory.createPolicy("default", {
      createScriptURL: input => (allowScriptURL(input, origin) ? input : null),
      createHTML: (input, _type, sink) => (sinkAllowed(HTML_SINKS, sink) ? input : null),
      createScript: (input, _type, sink) => (sinkAllowed(SCRIPT_SINKS, sink) ? input : null)
    })
  } catch {
    // A "default" policy already exists (e.g. a hot reload in dev): keep the first one.
  }
}
