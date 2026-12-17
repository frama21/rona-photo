/**
 * The photos of a large project, split over `images-NNN.json` files beside its index (`project-db.json`). The index is
 * written last and carries one checksum per shard, so a save that was cut short reads back as the version before it: a
 * shard that does not match the index is taken from its `.bak`. File names and contents stay readable by older builds.
 */
import type { ShardedDBMeta, ShardFiles, ShardRead, ShardState } from "@/core/storage/types"
import { IMAGES_SHARDED_MARKER, SHARD_SIZE } from "@/core/storage/constants"

const states = new Map<string, ShardState>()

/**
 * The file name of a shard.
 * @param i - The shard's index.
 * @returns For example `images-001.json`.
 */
const shardName = (i: number): string => `images-${String(i).padStart(3, "0")}.json`

/**
 * SHA-256 of a text (computed off the main thread by the browser).
 * @param text - The text.
 * @returns The hash in hex, or "" where the browser has no Web Crypto (plain HTTP): shards are then neither skipped
 * nor checked.
 */
async function checksum(text: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return ""
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Whether a shard still holds the very photos last written to it. The store replaces a photo when it changes and freezes
 * it, so the same frozen object means the same contents; a photo that could change in place never counts.
 * @param photos - The shard's photos now.
 * @param before - Those on disk, if known.
 * @returns True when nothing changed.
 */
const samePhotos = (photos: unknown[], before: unknown[] | undefined): boolean =>
  photos.length === before?.length && photos.every((p, i) => p === before[i] && Object.isFrozen(p))

/**
 * Parses a shard.
 * @param text - The file's text, or null.
 * @returns Its photos, or null when the text is not a list.
 */
function parseShard(text: string | null): unknown[] | null {
  if (text === null) return null
  try {
    const images = JSON.parse(text) as unknown
    return Array.isArray(images) ? images : null
  } catch {
    return null
  }
}

/**
 * Writes the changed shards of a project. The caller writes the returned index afterwards, then calls `commit`.
 * @param projectId - The project.
 * @param files - The project's files.
 * @param images - All its photos.
 * @param previous - Reads the index on disk (asked only when its checksums are not known yet).
 * @returns The index fields, whether every backup was written, and `commit`.
 */
export async function writeShards(
  projectId: string,
  files: ShardFiles,
  images: unknown[],
  previous: () => Promise<Partial<ShardedDBMeta> | null>
): Promise<{ meta: ShardedDBMeta; backedUp: boolean; commit: () => void }> {
  let state = states.get(projectId)
  if (!state) {
    state = {
      onDisk: new Map(),
      written: new Map(),
      committed: (await previous())?.imageChecksums ?? [],
      rotated: new Set()
    }
    states.set(projectId, state)
  }
  const { onDisk, written, committed, rotated } = state
  let backedUp = true
  const count = Math.ceil(images.length / SHARD_SIZE)
  const sums = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const name = shardName(i)
      const photos = images.slice(i * SHARD_SIZE, (i + 1) * SHARD_SIZE)
      const known = onDisk.get(name)
      if (known && samePhotos(photos, written.get(name))) return known
      const json = JSON.stringify(photos)
      const sum = await checksum(json)
      if (sum && known === sum) {
        written.set(name, photos)
        return sum
      }
      const current = rotated.has(name) ? null : await files.read(name)
      // Only the version the index knows is worth keeping: one left by a failed save must not replace it.
      if (current !== null && (!committed[i] || (await checksum(current)) === committed[i])) {
        const kept = await files.write(`${name}.bak`, current).then(
          () => true,
          () => false
        )
        if (kept) rotated.add(name)
        else backedUp = false
      }
      onDisk.delete(name) // unknown until the write is verified, so a failed one is written again
      await files.write(name, json)
      if ((await files.read(name)) !== json) throw new Error(`${name} could not be read back`)
      onDisk.set(name, sum)
      written.set(name, photos)
      return sum
    })
  )
  return {
    meta: {
      images: IMAGES_SHARDED_MARKER,
      imageChunks: count,
      imageCount: images.length,
      ...(sums.every(Boolean) ? { imageChecksums: sums } : {})
    },
    backedUp,
    commit: () => {
      state.committed = sums
      rotated.clear()
    }
  }
}

/**
 * Reads the photos of a sharded project. Each shard must match the index; otherwise its `.bak` is tried, then whatever
 * copy still parses.
 * @param projectId - The project.
 * @param files - The project's files.
 * @param meta - The index.
 * @returns The photos in order, and how many could not be read from any copy.
 */
export async function readShards(projectId: string, files: ShardFiles, meta: ShardedDBMeta): Promise<ShardRead> {
  const onDisk = new Map<string, string>()
  const sums = meta.imageChecksums ?? []
  let missing = 0
  const shards = await Promise.all(
    Array.from({ length: meta.imageChunks }, async (_, i) => {
      const name = shardName(i)
      const main = await files.read(name)
      const sum = main !== null && sums[i] ? await checksum(main) : ""
      if (sum) onDisk.set(name, sum)
      const matches = !sums[i] || !sum || sum === sums[i]
      const images = parseShard(main)
      if (images && matches) return images
      const backup = await files.read(`${name}.bak`)
      const usable = backup !== null && (!sums[i] || !sum || (await checksum(backup)) === sums[i])
      const found = (usable ? parseShard(backup) : null) ?? images ?? parseShard(backup)
      if (found) return found
      missing += Math.min(SHARD_SIZE, (meta.imageCount ?? Infinity) - i * SHARD_SIZE)
      return []
    })
  )
  states.set(projectId, { onDisk, written: new Map(), committed: sums, rotated: new Set() })
  return { images: shards.flat(), missing }
}

/**
 * Deletes a project's shards (it became small enough for one file, or its storage was cleared).
 * @param projectId - The project.
 * @param files - The project's files.
 */
export async function dropShards(projectId: string, files: ShardFiles): Promise<void> {
  states.delete(projectId)
  // Probed on disk rather than from memory, so leftovers of earlier sessions go too.
  for (let i = 0; (await files.read(shardName(i))) !== null; i++) {
    await files.remove(shardName(i))
    await files.remove(`${shardName(i)}.bak`)
  }
}
