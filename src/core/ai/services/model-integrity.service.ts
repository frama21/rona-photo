/**
 * Fail-closed integrity check for a fetched model (SRS-FTR-051): the SHA-256 of the bytes must equal the manifest's before
 * an ONNX session is created. A model with no manifest entry is unavailable too — the manifest is the allow-list.
 */
import { modelEntry } from "@/core/ai/helpers/model-manifest.helpers"

export class ModelIntegrityError extends Error {
  constructor(
    readonly model: string,
    readonly reason: "unlisted" | "size" | "hash"
  ) {
    super(
      reason === "unlisted"
        ? `Model "${model}" is not in the manifest`
        : `Model "${model}" does not match the manifest (${reason}); it was not used`
    )
    this.name = "ModelIntegrityError"
  }
}

/**
 * Hex SHA-256 of some bytes.
 * @param bytes - The data.
 * @returns The lowercase hex digest.
 */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Resolves when the bytes are the listed model; rejects with a `ModelIntegrityError` otherwise.
 * @param name - The model name.
 * @param bytes - The downloaded bytes.
 */
export async function verifyModelBytes(name: string, bytes: ArrayBuffer): Promise<void> {
  const entry = modelEntry(name)
  if (!entry) throw new ModelIntegrityError(name, "unlisted")
  if (bytes.byteLength !== entry.size) throw new ModelIntegrityError(name, "size")
  if ((await sha256Hex(bytes)) !== entry.sha256) throw new ModelIntegrityError(name, "hash")
}
