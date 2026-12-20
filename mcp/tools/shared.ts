// What every tool needs: where it runs (the open tab, or the project folder on disk), how results and errors look, and
// the one-line stderr log.
import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { BridgeError, type Bridge } from "../bridge.ts"
import { auditDisk, projectRoot } from "../disk.ts"

export interface ToolContext {
  mcp: McpServer
  bridge: Bridge
  /** Why the bridge could not listen (the port is taken), shown when no tab is connected. */
  bridgeProblem: () => string | null
  /** The last project a tool read or the tab reported, for the `rona://project` resource. */
  remember: (project: Record<string, unknown>) => void
}

/** A colour label a tool names: a preset, "none", or a custom colour as canonical hex (lowercase `#rrggbb`). */
export const labelSchema = z
  .union([
    z.enum(["red", "yellow", "green", "blue", "purple", "none"]),
    z.string().regex(/^#[0-9a-f]{6}$/, "a custom colour is lowercase #rrggbb")
  ])
  .describe("red, yellow, green, blue, purple, none, or a custom colour as lowercase hex like #14b8a6")

/** The extra argument of a tool callback, as far as progress reporting needs it. */
export interface ToolExtra {
  _meta?: { progressToken?: string | number }
  sendNotification: (n: {
    method: "notifications/progress"
    params: { progressToken: string | number; progress: number; total: number; message?: string }
  }) => Promise<void>
}

/**
 * A tool result with JSON text.
 * @param data - What to return.
 * @returns The MCP result.
 */
const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] })

/**
 * A tool failure as `{code, message}`.
 * @param err - What was thrown.
 * @returns The MCP error result.
 */
function fail(err: unknown) {
  const code = err instanceof BridgeError ? err.code : "FAILED"
  const message = err instanceof Error ? err.message : String(err)
  return { isError: true as const, content: [{ type: "text" as const, text: JSON.stringify({ code, message }) }] }
}

/**
 * The tool arguments without `project_path` (the tab and the disk parsers do not take it).
 * @param args - The tool arguments.
 * @returns The same arguments minus `project_path`.
 */
export function withoutProjectPath<T extends { project_path?: string }>(args: T): Omit<T, "project_path"> {
  const params: Omit<T, "project_path"> & { project_path?: string } = { ...args }
  delete params.project_path
  return params
}

/**
 * Where a call runs: the connected tab with a project open, else the project folder on disk.
 * @param ctx - The tool context.
 * @param projectPath - The `project_path` parameter, if any.
 * @returns `tab`, or `disk` with the folder.
 */
export async function placeOf(
  ctx: ToolContext,
  projectPath: string | undefined
): Promise<{ via: "tab" } | { via: "disk"; root: string }> {
  const hello = ctx.bridge.hello()
  if (hello?.project) return { via: "tab" }
  if (projectPath) return { via: "disk", root: await projectRoot(projectPath) }
  if (hello)
    throw new BridgeError(
      "NO_PROJECT",
      "RONA is connected but no project is open: open one there, or pass project_path"
    )
  throw new BridgeError(
    "NO_TAB",
    ctx.bridgeProblem() ??
      "Open RONA, open the project, and turn on Settings > MCP (or pass project_path for a folder on disk)"
  )
}

/**
 * Calls the tab, forwarding progress to the MCP client when it asked for it.
 * @param ctx - The tool context.
 * @param method - The tab method (the tool name).
 * @param params - Its params.
 * @param extra - The tool callback's extra argument.
 * @returns The tab's data.
 */
export function viaTab(
  ctx: ToolContext,
  method: string,
  params: Record<string, unknown>,
  extra?: ToolExtra
): Promise<Record<string, unknown>> {
  const token = extra?._meta?.progressToken
  const onProgress =
    token === undefined || !extra
      ? undefined
      : (progress: number, message?: string) =>
          void extra
            .sendNotification({
              method: "notifications/progress",
              params: { progressToken: token, progress, total: 1, message }
            })
            .catch(() => undefined)
  return ctx.bridge.call(method, params, onProgress) as Promise<Record<string, unknown>>
}

/**
 * Runs a tool body with the stderr log, and, for a call that ran on disk, the audit line in the folder.
 * @param tool - The tool name.
 * @param params - Its params (for the log).
 * @param body - The work; returns the data and, for disk calls, the folder to audit in.
 * @returns The MCP result.
 */
export async function run(
  tool: string,
  params: Record<string, unknown>,
  body: () => Promise<{ data: unknown; summary: string; auditRoot?: string }>
) {
  try {
    const r = await body()
    console.error(`[rona-mcp] ${tool}: ${r.summary}`)
    if (r.auditRoot)
      await auditDisk(r.auditRoot, { tool, params, ok: true, text: r.summary }).catch(() => undefined)
    return ok(r.data)
  } catch (err) {
    const e = fail(err)
    console.error(`[rona-mcp] ${tool} failed: ${e.content[0].text}`)
    return e
  }
}
