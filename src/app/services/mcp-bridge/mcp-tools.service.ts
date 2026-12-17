/**
 * What each MCP tool does in the tab. Every tool goes through the same store actions as the UI, so the screen changes
 * at once, the app's undo applies and the project saves as usual. Params are checked again here: the server is a
 * separate process and its messages are not trusted (Mcp.mdx, "Keamanan").
 */
import { resetState } from "@/core/edit"
import { useAppStore } from "@/app/stores"
import type { CatalogSlice } from "@/app/stores"
import { APP_VERSION } from "@/app/config"
import { applyPartialSettings, createDefaultEditSettings, isSettingsModified } from "@/core/entities/edit-settings"
import { BUILT_IN_PRESETS } from "@/core/entities/preset"
import type { ImageRecord } from "@/core/entities/image-record"
import {
  matchesPhotoFilter,
  parseAdjust,
  parseApplyPreset,
  parseExport,
  parseGetPhoto,
  parseListPhotos,
  parsePhotos,
  parseSetMarks,
  resolvePhotos,
  summarizePhoto,
  type McpParsed
} from "@/core/entities/mcp-bridge"
import { planBridgeExport, runBridgeExport } from "@/features/export"
import { checkSettingsPatch, isBusy, whatIsBusy } from "./helpers"
import { McpToolError } from "./mcp-tool-error.service"
import type { McpToolContext, McpToolHandler, McpToolOutcome } from "./types"

/** The label of the last batch this bridge made, so `undo` only takes back what the AI agent did. */
let lastMcpLabel: string | null = null

/**
 * The checked params, or an `INVALID` error.
 * @param parsed - The result of a params parser.
 * @returns The value.
 */
function valid<T>(parsed: McpParsed<T>): T {
  if (!parsed.ok) throw new McpToolError("INVALID", parsed.message)
  return parsed.value
}

/**
 * The open project's photos, or `NO_PROJECT`.
 * @returns The photos.
 */
function projectImages(): ImageRecord[] {
  const c = useAppStore.getState().catalog
  if (!c.projectId) throw new McpToolError("NO_PROJECT", "No project is open in RONA")
  return c.images
}

/**
 * Refuses a change while a dialog or a long job is on.
 */
function assertIdle(): void {
  if (isBusy()) throw new McpToolError("BUSY", `RONA is busy (${whatIsBusy()}); try again in a moment`)
}

/**
 * Whether a photo has been edited.
 * @param img - The photo.
 * @returns True when its settings or masks differ from an untouched photo.
 */
const hasEdits = (img: ImageRecord): boolean => isSettingsModified(img.editSettings) || img.masks.length > 0

/**
 * The photos a call names; none found is `NOT_FOUND`.
 * @param refs - Ids or paths.
 * @returns The photos, and refs that matched nothing.
 */
function photosOf(refs: string[]): { found: ImageRecord[]; unknown: string[] } {
  const r = resolvePhotos(projectImages(), refs)
  if (r.found.length === 0)
    throw new McpToolError("NOT_FOUND", `No photo matches: ${r.unknown.slice(0, 5).join(", ")}`)
  return r
}

/**
 * Names the photos of a plan or a result.
 * @param found - The photos.
 * @returns Their paths, at most 20.
 */
const paths = (found: ImageRecord[]): string[] => found.slice(0, 20).map(i => i.relativePath)

/**
 * The app, its version, and the open project.
 * @returns The data for the caller and a line for the audit log.
 */
const getStatus: McpToolHandler = async () => {
  const c = useAppStore.getState().catalog
  const project = c.projectId
    ? { id: c.projectId, name: c.projectName, photos: c.images.length, mode: c.projectMode }
    : null
  return {
    data: { app: "rona-photo", version: APP_VERSION, project, busy: isBusy() ? whatIsBusy() : null },
    summary: project ? `project ${project.name}` : "no project"
  }
}

/**
 * The photos, filtered and paged.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const listPhotos: McpToolHandler = async params => {
  const f = valid(parseListPhotos(params))
  const all = projectImages().filter(img => matchesPhotoFilter(img, f, hasEdits(img)))
  const page = all.slice(f.offset, f.offset + f.limit)
  return {
    data: { total: all.length, offset: f.offset, photos: page.map(img => summarizePhoto(img, hasEdits(img))) },
    summary: `${page.length} of ${all.length} photos`
  }
}

/**
 * One photo in detail.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const getPhoto: McpToolHandler = async params => {
  const { photo } = valid(parseGetPhoto(params))
  const img = resolvePhotos(projectImages(), [photo]).found[0]
  if (!img) throw new McpToolError("NOT_FOUND", `No photo matches: ${photo}`)
  const defaults = createDefaultEditSettings() as unknown as Record<string, unknown>
  const own = img.editSettings as unknown as Record<string, unknown>
  const adjustments = Object.fromEntries(
    Object.keys(own)
      .filter(k => k !== "cameraProfile" && JSON.stringify(own[k]) !== JSON.stringify(defaults[k]))
      .map(k => [k, own[k]])
  )
  return {
    data: {
      ...summarizePhoto(img, hasEdits(img)),
      edited_at: img.editedAt,
      adjustments,
      masks: img.masks.length,
      history: img.history.slice(-10).map(h => h.label),
      title: img.metadata.title,
      caption: img.metadata.caption
    },
    summary: img.relativePath
  }
}

/**
 * Rating, label, flag and keywords on photos.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const setMarks: McpToolHandler = async params => {
  const p = valid(parseSetMarks(params))
  const { found, unknown } = photosOf(p.photos)
  const plan = { photos: found.length, unknown: unknown.length, paths: paths(found) }
  if (p.dryRun) return { data: { dry_run: true, ...plan }, summary: `dry run: ${found.length} photos` }
  assertIdle()
  const ids = found.map(i => i.id)
  const catalog = useAppStore.getState().catalog
  if (p.rating !== undefined) catalog.setRating(ids, p.rating)
  if (p.label !== undefined) catalog.setColorLabel(ids, p.label)
  if (p.flag !== undefined) catalog.setFlag(ids, p.flag)
  if (p.addKeywords.length > 0) catalog.addKeywords(ids, p.addKeywords)
  for (const k of p.removeKeywords) catalog.removeKeyword(ids, k)
  return { data: { changed: found.length, unknown: unknown.length }, summary: `marks on ${found.length} photos` }
}

/**
 * The built-in and project presets.
 * @returns The data for the caller and a line for the audit log.
 */
const listPresets: McpToolHandler = async () => {
  projectImages()
  const user = useAppStore.getState().catalog.presets
  const presets = [...BUILT_IN_PRESETS, ...user].map(p => ({
    id: p.id,
    name: p.name,
    folder: p.folder,
    category: p.category,
    panels: p.panels
  }))
  return { data: { presets }, summary: `${presets.length} presets` }
}

/**
 * Runs one edit over photos as an undoable batch.
 * @param label - The history label.
 * @param ids - The photos.
 * @param build - New settings per photo.
 * @returns How many photos changed.
 */
function batch(label: string, ids: string[], build: Parameters<CatalogSlice["editBatch"]>[2]): number {
  lastMcpLabel = label
  return useAppStore.getState().catalog.editBatch(ids, label, build)
}

/**
 * Applies a preset to photos as one undoable batch.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const applyPreset: McpToolHandler = async params => {
  const p = valid(parseApplyPreset(params))
  const { found } = photosOf(p.photos)
  const want = p.preset.toLowerCase()
  const all = [...useAppStore.getState().catalog.presets, ...BUILT_IN_PRESETS]
  const preset = all.find(x => x.id === p.preset) ?? all.find(x => x.name.toLowerCase() === want)
  if (!preset) throw new McpToolError("NOT_FOUND", `No preset matches: ${p.preset}`)
  if (p.dryRun)
    return {
      data: { dry_run: true, preset: preset.name, photos: found.length, paths: paths(found) },
      summary: `dry run: ${preset.name}`
    }
  assertIdle()
  const n = batch(
    `Applied Preset "${preset.name}" (AI agent)`,
    found.map(i => i.id),
    img => ({
      settings: applyPartialSettings(img.editSettings, preset.settings)
    })
  )
  return { data: { applied: n, preset: preset.name }, summary: `preset ${preset.name} on ${n} photos` }
}

/**
 * Sets adjustments on photos (clamped) as one undoable batch.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const setAdjustments: McpToolHandler = async params => {
  const p = valid(parseAdjust(params))
  const { found } = photosOf(p.photos)
  // Checked against the first photo's shape; every photo shares it.
  valid(checkSettingsPatch(found[0].editSettings, p.settings))
  if (p.dryRun)
    return {
      data: { dry_run: true, photos: found.length, keys: Object.keys(p.settings), paths: paths(found) },
      summary: "dry run"
    }
  assertIdle()
  const n = batch(
    "Adjusted (AI agent)",
    found.map(i => i.id),
    img => ({
      settings: applyPartialSettings(img.editSettings, valid(checkSettingsPatch(img.editSettings, p.settings)))
    })
  )
  return {
    data: { adjusted: n, keys: Object.keys(p.settings) },
    summary: `adjusted ${Object.keys(p.settings).join(",")} on ${n} photos`
  }
}

/**
 * Resets every edit on photos as one undoable batch.
 * @param params - The call's params (checked again here).
 * @returns The data for the caller and a line for the audit log.
 */
const resetEdits: McpToolHandler = async params => {
  const p = valid(parsePhotos(params))
  const { found } = photosOf(p.photos)
  const edited = found.filter(hasEdits)
  if (p.dryRun)
    return {
      data: { dry_run: true, photos: found.length, with_edits: edited.length, paths: paths(edited) },
      summary: "dry run"
    }
  assertIdle()
  const n = batch(
    "Reset All (AI agent)",
    found.map(i => i.id),
    img => {
      const clean = resetState(img)
      return { settings: clean.editSettings, masks: clean.masks }
    }
  )
  return { data: { reset: n }, summary: `reset ${n} photos` }
}

/**
 * Takes back the last batch the AI agent made, except on photos edited again since (`skipped`).
 * @returns The data for the caller and a line for the audit log.
 */
const undo: McpToolHandler = async () => {
  assertIdle()
  const catalog = useAppStore.getState().catalog
  if (!lastMcpLabel || catalog.lastBatch?.label !== lastMcpLabel)
    throw new McpToolError("NOT_FOUND", "Nothing from the AI agent to undo")
  const label = lastMcpLabel
  lastMcpLabel = null
  const { undone, skipped } = catalog.undoLastBatch()
  return { data: { undone: label, photos: undone, skipped }, summary: `undid ${label}` }
}

/**
 * Follows the status bar while an export runs, as progress for the server.
 * @param ctx - The call's context.
 * @returns A function that stops following.
 */
function followExport(ctx: McpToolContext): () => void {
  return useAppStore.subscribe(state => {
    const op = state.status.operations.find(o => o.id.startsWith("export-") && o.state === "running")
    if (op) ctx.progress(Math.min(1, Math.max(0, op.progress / 100)), op.label)
  })
}

/**
 * Exports photos into the project folder.
 * @param params - The call's params (checked again here).
 * @param ctx - Reports progress to the server.
 * @returns The data for the caller and a line for the audit log.
 */
const exportPhotos: McpToolHandler = async (params, ctx) => {
  const p = valid(parseExport(params))
  const { found } = photosOf(p.photos)
  let plan
  try {
    plan = await planBridgeExport(found, p)
  } catch (err) {
    throw toToolError(err)
  }
  const overwrites = plan.files.filter(f => f.exists).map(f => f.path)
  if (p.dryRun)
    return {
      data: { dry_run: true, photos: found.length, files: plan.files.slice(0, 20).map(f => f.path), overwrites },
      summary: `dry run: ${found.length} files, ${overwrites.length} would be replaced`
    }
  assertIdle()
  if (overwrites.length > 0 && !p.allowOverwrite)
    throw new McpToolError("DENIED", `${overwrites.length} files would be replaced and nothing confirmed that`)
  const stop = followExport(ctx)
  try {
    const r = await runBridgeExport(found, p)
    const failedNote = r.failed.length ? `, ${r.failed.length} failed` : ""
    const out: McpToolOutcome = {
      data: { exported: r.exported, failed: r.failed, cancelled: r.cancelled, files: r.files.slice(0, 50) },
      summary: `exported ${r.exported}${failedNote}`
    }
    return out
  } catch (err) {
    throw toToolError(err)
  } finally {
    stop()
  }
}

/**
 * A thrown value as a tool error (the export module reports its own `INVALID` and `FAILED`).
 * @param err - What was thrown.
 * @returns The error to send.
 */
function toToolError(err: unknown): McpToolError {
  if (err instanceof McpToolError) return err
  const code = (err as { code?: unknown } | null)?.code
  const message = err instanceof Error ? err.message : "Export failed"
  return new McpToolError(code === "INVALID" ? "INVALID" : "FAILED", message)
}

/**
 * The handler of a tool.
 * @param method - The tool name (the `call` method).
 * @returns The handler, or undefined for an unknown tool.
 */
export function toolFor(method: string): McpToolHandler | undefined {
  const tools: Record<string, McpToolHandler> = {
    get_status: getStatus,
    list_photos: listPhotos,
    get_photo: getPhoto,
    set_marks: setMarks,
    list_presets: listPresets,
    apply_preset: applyPreset,
    set_adjustments: setAdjustments,
    reset_edits: resetEdits,
    undo,
    export_photos: exportPhotos
  }
  return Object.hasOwn(tools, method) ? tools[method] : undefined
}
