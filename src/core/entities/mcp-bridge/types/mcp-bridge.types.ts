/**
 * The MCP bridge contract (design-system/foundations/Mcp.mdx, design-system/lib/mcp-bridge.ts): messages between the
 * local MCP server (`mcp/server.ts`, Node) and the open RONA tab. Shared by both sides; no DOM, no Node, no app imports.
 */
import type { HexColor, PresetLabel } from "../../label-color"

export type McpApp = "nata-sort" | "rona-photo" | "kala-video"

export type McpErrorCode = "NO_TAB" | "NO_PROJECT" | "NOT_FOUND" | "INVALID" | "BUSY" | "DENIED" | "FAILED"

interface McpProjectRef {
  /** RONA `db.id`. */
  id: string
  /** The project folder's name. */
  name: string
}

/** Tab to server: first message after connecting, and again whenever a project opens or closes. */
export interface McpHello {
  type: "hello"
  protocol: number
  app: McpApp
  version: string
  project: McpProjectRef | null
}

/** Server to tab: run one action. `method` is the tool name without a prefix. */
export interface McpCall {
  type: "call"
  id: string
  method: string
  params: Record<string, unknown>
}

/** Tab to server: the outcome of one call. */
export type McpResult =
  | { type: "result"; id: string; ok: true; data: unknown }
  | { type: "result"; id: string; ok: false; error: { code: McpErrorCode; message: string } }

/** Tab to server: progress of a long call (0..1); it resets that call's timeout. */
export interface McpProgress {
  type: "progress"
  id: string
  progress: number
  message?: string
}

export type McpTabMessage = McpHello | McpResult | McpProgress
export type McpServerMessage = McpCall

/** The outcome of checking untrusted tool parameters. */
export type McpParsed<T> = { ok: true; value: T } | { ok: false; message: string }

/** A label a tool names: a preset, "none", or a custom colour as canonical hex (`#rrggbb`, lowercase). */
export type McpLabel = PresetLabel | HexColor | "none"
export type McpFlag = "pick" | "reject" | "none"

export interface McpListPhotosParams {
  limit: number
  offset: number
  minRating?: number
  flag?: McpFlag
  label?: McpLabel
  keyword?: string
  hasEdits?: boolean
}

export interface McpSetMarksParams {
  photos: string[]
  rating?: 0 | 1 | 2 | 3 | 4 | 5
  label?: McpLabel
  flag?: McpFlag
  addKeywords: string[]
  removeKeywords: string[]
  dryRun: boolean
}

export interface McpPhotosParams {
  photos: string[]
  dryRun: boolean
}

export interface McpApplyPresetParams extends McpPhotosParams {
  preset: string
}

export interface McpAdjustParams extends McpPhotosParams {
  settings: Record<string, unknown>
}

export interface McpExportParams extends McpPhotosParams {
  format: "jpeg" | "png" | "tiff"
  quality?: number
  longEdge?: number
  target: "next_to_original" | "folder"
  /** A folder inside the project (relative, no `..`), for `target: "folder"`. */
  folder?: string
  /** Set by the server only after a human confirmed overwriting. */
  allowOverwrite: boolean
}

/** What both sides need of a photo to list it and to filter. */
export interface McpPhotoLike {
  id: string
  fileName: string
  relativePath: string
  rating: number
  colorLabel: string
  flag: string
  keywords: string[]
  dimensions: { width: number; height: number }
  captureDate: string
  exif: {
    camera?: string
    lens?: string
    iso?: number
    aperture?: number
    shutter?: number
    focalLength?: number
  }
  source?: { path: string; fp: string; app: string }
  missing?: boolean
}
