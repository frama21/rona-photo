import { describe, it, expect } from "bun:test"
import { mockModule } from "@/test/mock-module"

await mockModule("@/core/ai/helpers/model-manifest.helpers", () => ({
  modelEntry: (name: string) =>
    name === "known"
      ? {
          file: "known.onnx",
          version: 1,
          size: 4,
          sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
          purpose: "",
          licence: "",
          attribution: "",
          source: ""
        }
      : undefined
}))

const { verifyModelBytes, sha256Hex, ModelIntegrityError } =
  await import("../../../services/model-integrity.service")

describe("verifyModelBytes (SRS-FTR-051)", () => {
  const good = new TextEncoder().encode("test").buffer

  it("resolves when the bytes match the manifest's size and hash", async () => {
    await expect(verifyModelBytes("known", good)).resolves.toBeUndefined()
  })

  it("rejects a model that is not in the manifest (fail closed)", async () => {
    await expect(verifyModelBytes("unknown", good)).rejects.toThrow(ModelIntegrityError)
    await expect(verifyModelBytes("unknown", good)).rejects.toHaveProperty("reason", "unlisted")
  })

  it("rejects a size mismatch without hashing", async () => {
    const wrong = new Uint8Array(5).buffer
    await expect(verifyModelBytes("known", wrong)).rejects.toHaveProperty("reason", "size")
  })

  it("rejects a hash mismatch at the same size (tampered content)", async () => {
    const sameSize = new TextEncoder().encode("evil").buffer // 4 bytes, different hash
    await expect(verifyModelBytes("known", sameSize)).rejects.toHaveProperty("reason", "hash")
  })

  it("sha256Hex matches a known digest", async () => {
    expect(await sha256Hex(good)).toBe("9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08")
  })
})
