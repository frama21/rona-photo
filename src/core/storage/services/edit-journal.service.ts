/**
 * The edit journal: every finished edit is noted in IndexedDB at once, and forgotten when a verified save holds it. What
 * is left belongs to a tab that died before its save, and is replayed when the project opens again.
 */
import { createStore, delMany, entries, keys, set, type UseStore } from "idb-keyval"
import { errorMessage } from "@/core/helpers"
import type { JournalEntry } from "../types"

const store: UseStore = createStore("rona-journal", "entries")

/** This page load. Its lock is held until the page is gone, which is how other tabs know whether it still lives. */
const tab = [
  Date.now(),
  Math.random() // NOSONAR: a tab id, not a secret: it only has to differ between tabs
]
  .map(n => n.toString(36).replace("0.", ""))
  .join("-")
/**
 * The lock a living tab holds.
 * @param id - The tab.
 * @returns The lock's name.
 */
const lockName = (id: string): string => `rona-tab:${id}`
let locked = false

let seq = 0
/** Entries this tab answers for: its own, and those it took over from a dead tab. */
let mine: { key: string; project: string; seq: number }[] = []

/**
 * Notes one finished edit.
 * @param project - The project.
 * @param change - What changed (structured-cloneable).
 */
export function journalEdit(project: string, change: unknown): void {
  if (!locked && navigator.locks) {
    locked = true
    void navigator.locks.request(lockName(tab), () => new Promise<never>(() => undefined)).catch(() => undefined)
  }
  seq += 1
  const key = `${project}/${tab}/${String(seq).padStart(12, "0")}`
  const entry: JournalEntry = { key, project, tab, seq, at: new Date().toISOString(), change }
  mine.push({ key, project, seq })
  void quietly(() => set(key, entry, store))
}

/**
 * Runs a journal operation. It never fails the edit or the save it belongs to: without IndexedDB there is no journal.
 * @param job - The operation.
 * @returns Its result, or undefined when it failed.
 */
async function quietly<T>(job: () => Promise<T>): Promise<T | undefined> {
  try {
    return await job()
  } catch (err) {
    console.warn("[Journal]", errorMessage(err))
    return undefined
  }
}

/**
 * The place in the journal now: a save of the state of this moment holds every entry up to it.
 * @returns The mark for `settleJournal`.
 */
export const journalMark = (): number => seq

/**
 * Forgets a project's entries: a verified save holds them, or the user chose the other version.
 * @param project - The project.
 * @param upTo - The mark taken with the saved state.
 */
export async function settleJournal(project: string, upTo: number): Promise<void> {
  const done = mine.filter(e => e.project === project && e.seq <= upTo)
  if (done.length === 0) return
  mine = mine.filter(e => !done.includes(e))
  const gone = done.map(e => e.key)
  await quietly(() => delMany(gone, store)) // if not: replayed once more at worst, where it changes nothing
}

/**
 * The entries of a project that no save holds, oldest first: this tab's own, and those of tabs that are gone. This tab
 * answers for them from now on.
 * @param project - The project.
 * @returns The entries.
 */
export async function takeJournal(project: string): Promise<JournalEntry[]> {
  const all = ((await quietly(() => entries<string, JournalEntry>(store))) ?? []).map(([, e]) => e)
  const held = new Set((await navigator.locks?.query())?.held?.map(l => l.name))
  const left = all
    .filter(e => e.project === project && (e.tab === tab || !held.has(lockName(e.tab))))
    .sort((a, b) => (a.tab === b.tab ? a.seq - b.seq : a.at.localeCompare(b.at)))
  const known = new Set(mine.map(e => e.key))
  mine.push(...left.filter(e => !known.has(e.key)).map(e => ({ key: e.key, project, seq })))
  return left
}

/**
 * How many entries wait for a save, over all projects.
 * @returns The count.
 */
export const journalSize = async (): Promise<number> => (await keys(store)).length

/**
 * Forgets everything noted for a project that is being deleted.
 * @param project - The project.
 */
export async function dropJournal(project: string): Promise<void> {
  mine = mine.filter(e => e.project !== project)
  await quietly(async () =>
    delMany(
      (await keys<string>(store)).filter(k => k.startsWith(`${project}/`)),
      store
    )
  )
}
