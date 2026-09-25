/**
 * Trusted Types report-only trial (SRS-NFR-012). A `securitypolicyviolation` event is the only
 * place a report-only violation surfaces client-side — there is no reporting endpoint by design
 * (Security.md §6.3) — so it's fed into the same diagnostics ring buffer "Copy diagnostics"
 * already reads (SRS-FTR-040), where it can be triaged without adding a new UI surface.
 */
import { recordError } from "../services/error-log.service"

/**
 * A short, allow-listed description: never includes page content, only the directive and sink.
 * @param e - The violation event.
 * @returns The diagnostics line.
 */
function describe(e: SecurityPolicyViolationEvent): string {
  const sink = e.blockedURI || e.sourceFile || "inline"
  return `Trusted Types (report-only): ${e.violatedDirective} blocked ${sink}`
}

/**
 * Wires the listener. `disposition === "report"` scopes this to the report-only trial — the
 * enforced CSP (delivered via <meta>) has no Trusted Types directive, so an "enforce" violation
 * here would mean something else entirely and isn't this trial's concern.
 * @param target - Where to listen (injectable for tests).
 */
export function watchTrustedTypesViolations(target: Pick<EventTarget, "addEventListener"> = window): void {
  target.addEventListener("securitypolicyviolation", event => {
    const e = event as SecurityPolicyViolationEvent
    if (e.disposition !== "report") return
    recordError(describe(e))
  })
}
