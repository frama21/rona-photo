/**
 * The catalog entries whose moved file has several candidates and still wait for the user (Katalog.mdx). Module
 * state with a subscribe API, read by the dialog; "Decide later" drops the questions until the folder is opened again.
 */
import { useAppStore } from "@/app/stores"
import { readCatalog } from "./catalog-file.service"
import { resolveAmbiguity } from "./catalog-reconcile.service"
import type { Ambiguity } from "../types/catalog-file.types"

let folder: FileSystemDirectoryHandle | null = null
let queue: readonly Ambiguity[] = []
const listeners = new Set<() => void>()

/**
 * Tells the dialog the queue changed.
 * @returns Nothing.
 */
const notify = (): void => listeners.forEach(l => l())

/**
 * Subscribes to queue changes (for `useSyncExternalStore`).
 * @param l - Called on every change.
 * @returns Unsubscribe.
 */
export const subscribeAmbiguities = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/**
 * The questions waiting.
 * @returns The queue (a new array only when it changed).
 */
export const getAmbiguities = (): readonly Ambiguity[] => queue

/**
 * Sets the questions of the folder that was just opened.
 * @param handle - The project folder.
 * @param list - The ambiguous entries.
 */
export function setAmbiguities(handle: FileSystemDirectoryHandle, list: readonly Ambiguity[]): void {
  folder = handle
  queue = list
  notify()
}

/** "Decide later": stops asking until the folder is opened again. */
export function decideLater(): void {
  queue = []
  notify()
}

/**
 * Answers the first question: the entry's file is `path`, or none of them (it becomes `missing`).
 * @param id - The catalog entry.
 * @param path - The chosen path, or null for "none of these".
 * @returns When the catalog is written and the open project shows the entry's data.
 */
export async function answerAmbiguity(id: string, path: string | null): Promise<void> {
  queue = queue.filter(a => a.id !== id)
  notify()
  if (!folder) return
  const result = await resolveAmbiguity(folder, id, path)
  if (!path || result !== "written") return
  // The photo now at that path takes the entry's data (catalog first).
  const entry = (await readCatalog(folder)).catalog?.files[id]
  const image = useAppStore.getState().catalog.images.find(i => i.relativePath === path)
  if (entry && image)
    useAppStore.getState().catalog.updateImage(image.id, {
      rating: entry.rating,
      colorLabel: entry.colorLabel ?? "none",
      flag: entry.flag ?? "none",
      keywords: [...entry.keywords]
    })
}
