#!/usr/bin/env bun
/**
 * Post-deploy verification (SRS-NFR-019, TC-158): after a deploy, confirm the live site actually
 * serves what CI built — production security headers, cross-origin isolation, and every AI model's
 * bytes matching the committed manifest. The models' addresses are read from `dist/`, so run it after building the
 * deployed commit. RAW-decode smoke lives separately as a Playwright spec (`e2e/deploy/raw-smoke.spec.ts`) since it
 * needs a real browser, not just HTTP checks.
 *
 * Usage: node scripts/verify-deployment.ts <deployed-url>
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { documentHeaders, securityHeaders } from "../src/app/config/security-headers.config.ts"
import { MODELS } from "./build-model-manifest.ts"

/** A response-headers lookup (`Headers`, or a Map in tests). */
interface HeaderSource {
  get(key: string): string | null | undefined
}

/**
 * Every production header must be present with the exact value; case-insensitive header lookup is the caller's job.
 * @param got - The response headers.
 * @returns One message per missing or wrong header.
 */
export function checkHeaders(got: HeaderSource): string[] {
  const problems: string[] = []
  // The deployed root URL is the document, so it carries the document-only headers as well.
  for (const [key, value] of Object.entries({ ...securityHeaders, ...documentHeaders })) {
    const actual = got.get(key)
    if (actual !== value) {
      const shown = actual === null ? "(missing)" : '"' + actual + '"'
      problems.push(`header ${key}: expected "${value}", got ${shown}`)
    }
  }
  if (!got.get("Strict-Transport-Security")) problems.push("header Strict-Transport-Security: missing")
  return problems
}

/**
 * COOP + COEP together are what makes `crossOriginIsolated` true client-side (already part of checkHeaders,
 *  this is just a named check so a report reads "cross-origin isolation: ok/failed" rather than two header diffs).
 * @param got - The response headers.
 * @returns An empty array, or one message when isolation is not set.
 */
export function checkCrossOriginIsolation(got: HeaderSource): string[] {
  const coop = got.get("Cross-Origin-Opener-Policy") === "same-origin"
  const coep = got.get("Cross-Origin-Embedder-Policy") === "require-corp"
  return coop && coep ? [] : ["cross-origin isolation: COOP and/or COEP not set for require-corp isolation"]
}

/**
 * A deployed model's bytes must match the manifest exactly — same guard as `check:models`, run against the live URL.
 * @param name - The model name.
 * @param bytes - The deployed file's bytes.
 * @param manifestEntry - Its manifest entry.
 * @returns One message per mismatch.
 */
export function checkModelBytes(
  name: string,
  bytes: Uint8Array,
  manifestEntry: { size: number; sha256: string } | undefined
): string[] {
  if (!manifestEntry) return [`model ${name}: no manifest entry`]
  const problems: string[] = []
  if (bytes.length !== manifestEntry.size) {
    problems.push(`model ${name}: deployed size ${bytes.length} != manifest ${manifestEntry.size}`)
  }
  const hash = createHash("sha256").update(bytes).digest("hex")
  if (hash !== manifestEntry.sha256) problems.push(`model ${name}: deployed SHA-256 differs from the manifest`)
  return problems
}

/**
 * A model's address on the live site, from the files the build emitted (`<name>-<hash>.onnx`).
 * @param root - The deployed URL, without a trailing slash.
 * @param name - The model name.
 * @param assets - The file names in `dist/assets`.
 * @returns The URL, or null when the build did not emit the model.
 */
export function modelAssetUrl(root: string, name: string, assets: string[]): string | null {
  const file = assets.find(f => new RegExp(String.raw`^${name}-[\w-]{8}\.onnx$`).test(f))
  return file ? `${root}/assets/${file}` : null
}

/** Checks the deployed URL's headers, isolation and model files, and exits non-zero on any problem. */
async function main() {
  const base = process.argv[2]
  if (!base) {
    console.error("Usage: node scripts/verify-deployment.ts <deployed-url>")
    process.exit(1)
  }
  const root = base.replace(/\/$/, "")
  const manifest = JSON.parse(readFileSync("src/core/ai/model-manifest.data.json", "utf8"))

  const problems = []
  const res = await fetch(root, { redirect: "follow" })
  problems.push(...checkHeaders(res.headers), ...checkCrossOriginIsolation(res.headers))

  // The same build CI deployed: run after `bun run build`.
  const assets = readdirSync("dist/assets")
  for (const m of MODELS) {
    const url = modelAssetUrl(root, m.name, assets)
    if (!url) {
      problems.push(`model ${m.name}: not in dist/assets (run bun run build first)`)
      continue
    }
    const r = await fetch(url)
    if (!r.ok) {
      problems.push(`model ${m.name}: ${url} -> HTTP ${r.status}`)
      continue
    }
    const bytes = new Uint8Array(await r.arrayBuffer())
    problems.push(...checkModelBytes(m.name, bytes, manifest.models?.[m.name]))
  }

  if (problems.length > 0) {
    const list = problems.map(p => "  - " + p).join("\n")
    console.error(`Post-deploy verification failed for ${root}:\n${list}`)
    process.exit(1)
  }
  console.log(`Post-deploy verification passed for ${root} (headers, isolation, ${MODELS.length} model hashes).`)
}

// Only run when invoked directly (`node scripts/verify-deployment.ts <url>`), not when imported for its exports.
if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    await main()
  } catch (err) {
    console.error(err)
    process.exit(1)
  }
}
