import { HTML_SINKS, SCRIPT_SINKS } from "@/app/constants/trusted-types-policy.constants"
import type { PolicyFactory } from "@/app/types/trusted-types-policy.types"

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
