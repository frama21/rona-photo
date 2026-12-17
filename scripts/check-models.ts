// Guard (SRS-FTR-050/052, SRS-NFR-016): every model file has a manifest entry whose size and SHA-256 match, every entry
// has a licence and an attribution, and a CC-BY model's attribution is in the README. Fails on drift.
import { existsSync, readFileSync } from "node:fs"
import { DIR, MANIFEST, MODELS, sha256 } from "./build-model-manifest.ts"

interface ModelEntry {
  size: number
  sha256: string
  licence: string
  attribution: string
  version: number
  credit?: string
}

/**
 * Checks each bundled model against the manifest (size, SHA-256) and its README entry.
 * @param manifest - The model manifest.
 * @param read - Reads a model file's bytes.
 * @param readmeText - src/core/ai/models/README.md.
 * @returns One message per problem.
 */
export function modelProblems(
  manifest: { models?: Record<string, ModelEntry> },
  read: (file: string) => Uint8Array,
  readmeText: string
): string[] {
  const bad: string[] = []
  for (const m of MODELS) {
    const e = manifest.models?.[m.name]
    if (!e) {
      bad.push(`${m.name}: missing from the manifest (run bun run models:manifest)`)
      continue
    }
    const bytes = read(`${DIR}/${m.name}.onnx`)
    if (bytes.length !== e.size) bad.push(`${m.name}: size ${bytes.length} ≠ manifest ${e.size}`)
    if (sha256(bytes) !== e.sha256)
      bad.push(`${m.name}: SHA-256 differs from the manifest (run bun run models:manifest)`)
    if (!e.licence || !e.attribution) bad.push(`${m.name}: licence and attribution are required`)
    if (!Number.isInteger(e.version) || e.version < 1) bad.push(`${m.name}: version must be a positive integer`)
    if (e.licence.startsWith("CC-BY") && !(e.credit && readmeText.includes(e.credit)))
      bad.push(`${m.name}: the CC-BY credit ("${e.credit ?? "missing"}") must appear in ${DIR}/README.md`)
  }
  return bad
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(MANIFEST)) {
    console.error(`FAIL ${MANIFEST} is missing (bun run models:manifest)`)
    process.exit(1)
  }
  const bad = modelProblems(
    JSON.parse(readFileSync(MANIFEST, "utf8")),
    (f: string) => readFileSync(f),
    readFileSync(`${DIR}/README.md`, "utf8")
  )
  console.log(`models: ${MODELS.length} in manifest, ${bad.length} problem(s)`)
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
