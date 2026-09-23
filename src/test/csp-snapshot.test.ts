/**
 * CSP snapshot + firebase.json mirror check (SRS-NFR-010). The build's Content-Security-Policy and its
 * dev/preview `securityHeaders` are the single source of truth in `vite.config.ts`; this locks them to
 * the approved value and proves `firebase.json`'s production header set doesn't drift from them.
 */
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import {
  CONTENT_SECURITY_POLICY,
  securityHeaders,
  TRUSTED_TYPES_REPORT_ONLY
} from "@shared/config/security-headers"

const APPROVED_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join("; ")

describe("Content-Security-Policy (SRS-NFR-010)", () => {
  it("equals the approved snapshot", () => {
    expect(CONTENT_SECURITY_POLICY).toBe(APPROVED_CSP)
  })

  it("never allows 'unsafe-eval' or 'unsafe-inline' script execution, and denies plugins/framing", () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain("'unsafe-eval'")
    expect(CONTENT_SECURITY_POLICY).toMatch(/script-src[^;]*'self'/)
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'")
  })
})

describe("firebase.json mirrors vite.config.ts's securityHeaders (SRS-NFR-010)", () => {
  const firebaseConfig = JSON.parse(readFileSync("firebase.json", "utf8")) as {
    hosting: { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> }
  }
  const catchAll = firebaseConfig.hosting.headers.find(h => h.source === "**")
  const byKey = new Map((catchAll?.headers ?? []).map(h => [h.key, h.value]))

  it("carries every dev/preview security header with the same value", () => {
    for (const [key, value] of Object.entries(securityHeaders)) {
      expect(byKey.get(key)).toBe(value)
    }
  })

  it("also sends HSTS — the one header only production needs (there is no HTTPS to protect in dev)", () => {
    expect(byKey.get("Strict-Transport-Security")).toBeDefined()
  })
})

describe("Trusted Types report-only trial (SRS-NFR-012)", () => {
  it("is report-only, not enforced — nothing in the approved CSP <meta> requires Trusted Types", () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain("trusted-types")
    expect(TRUSTED_TYPES_REPORT_ONLY).toBe("require-trusted-types-for 'script'")
  })

  it("is carried by securityHeaders (and therefore mirrored into firebase.json by the test above)", () => {
    expect(securityHeaders["Content-Security-Policy-Report-Only"]).toBe(TRUSTED_TYPES_REPORT_ONLY)
  })
})
