/** Trusted Types report-only trial (SRS-NFR-012): violations feed the diagnostics ring buffer. */
import { describe, it, expect, beforeEach } from "vitest"
import { watchTrustedTypesViolations } from "@/shared/helpers/trusted-types-report.helpers"
import { recentErrors, clearErrorLog } from "@/shared/services/error-log.service"

/** A minimal fake EventTarget that captures the listener so a fake event can be dispatched by hand
 *  (jsdom doesn't implement SecurityPolicyViolationEvent, and the real one requires a real violation). */
function fakeTarget() {
  let listener: ((e: unknown) => void) | undefined
  return {
    addEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
      listener = cb as (e: unknown) => void
    },
    dispatch: (e: unknown) => listener?.(e)
  }
}

describe("watchTrustedTypesViolations", () => {
  beforeEach(() => clearErrorLog())

  it("records a report-only violation into the diagnostics log", () => {
    const target = fakeTarget()
    watchTrustedTypesViolations(target)
    target.dispatch({
      disposition: "report",
      violatedDirective: "require-trusted-types-for",
      blockedURI: "eval"
    })
    expect(recentErrors()).toHaveLength(1)
    expect(recentErrors()[0]).toContain("require-trusted-types-for")
    expect(recentErrors()[0]).toContain("eval")
  })

  it("ignores an enforced violation — this trial only covers the report-only header", () => {
    const target = fakeTarget()
    watchTrustedTypesViolations(target)
    target.dispatch({ disposition: "enforce", violatedDirective: "script-src", blockedURI: "inline" })
    expect(recentErrors()).toHaveLength(0)
  })

  it("falls back to sourceFile, then 'inline', when there's no blockedURI", () => {
    const target = fakeTarget()
    watchTrustedTypesViolations(target)
    target.dispatch({
      disposition: "report",
      violatedDirective: "require-trusted-types-for",
      sourceFile: "app.js"
    })
    expect(recentErrors()[0]).toContain("app.js")
  })
})
