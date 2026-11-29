/**
 * The audit log of what Claude did (Mcp.mdx, "Log audit"): one JSON line per call in `.rona-mcp-log.jsonl` at the root of
 * the project folder (an OPFS project keeps it in its OPFS folder), cut to the last 1000 lines. No file contents.
 */
import { storage } from "@/core/storage/services/storage.service"
import { getProjectDirHandle } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import type { McpAuditEntry } from "./types/mcp-audit.types"
import { MCP_LOG_FILENAME, MCP_LOG_MAX_LINES, compactParams } from "@/shared/entities/mcp-bridge"

/** One write at a time, in order. */
let chain: Promise<unknown> = Promise.resolve()

/**
 * Where the log of the open project lives.
 * @returns The folder, or null when there is no project or no place for it.
 */
async function logFolder(): Promise<FileSystemDirectoryHandle | null> {
  const { projectId, projectMode } = useAppStore.getState().catalog
  if (!projectId) return null
  return projectMode === "directory" ? getProjectDirHandle(projectId) : storage.opfsProjectDir(projectId)
}

/**
 * Adds one line to the log and cuts it to the last `MCP_LOG_MAX_LINES`. Never throws: a log that cannot be written
 * must not fail the call.
 * @param entry - What was called and how it went.
 * @returns Resolves when written (or given up).
 */
export function auditLog(entry: McpAuditEntry): Promise<void> {
  /** Appends the line. */
  const run = async (): Promise<void> => {
    const dir = await logFolder()
    if (!dir) return
    const handle = await dir.getFileHandle(MCP_LOG_FILENAME, { create: true })
    const old = await (await handle.getFile()).text()
    const line = JSON.stringify({
      at: new Date().toISOString(),
      tool: entry.tool,
      params: compactParams(entry.params),
      ok: entry.ok,
      ...(entry.ok ? { summary: entry.text } : { error: entry.text })
    })
    const lines = (old ? old.split("\n").filter(Boolean) : []).concat(line).slice(-MCP_LOG_MAX_LINES)
    const w = await handle.createWritable()
    await w.write(lines.join("\n") + "\n")
    await w.close()
  }
  chain = chain.then(run).catch(err => console.warn("[MCP] audit log not written:", err))
  return chain as Promise<void>
}
