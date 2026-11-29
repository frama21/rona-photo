// Builds the RONA MCP server: the bridge to the tab, the tools, the project resource and the prompt.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import { startBridge, type Bridge } from "./bridge.ts"
import { registerEditTools } from "./tools/edit.ts"
import { registerExportTool } from "./tools/export.ts"
import { registerMarksTool } from "./tools/marks.ts"
import { registerReadTools } from "./tools/read.ts"
import type { ToolContext } from "./tools/shared.ts"
import { VERSION } from "./version.ts"

export interface RonaServerOptions {
  port: number
  extraOrigins?: readonly string[]
  timeoutMs?: number
}

/**
 * Creates the server (not yet connected to a transport).
 * @param opts - The bridge port and extra allowed origins.
 * @returns The MCP server and the bridge.
 */
export function createRonaServer(opts: RonaServerOptions): { mcp: McpServer; bridge: Bridge } {
  const bridge = startBridge({ ...opts, log: line => console.error(`[rona-mcp] ${line}`) })
  let problem: string | null = null
  bridge.ready.catch((err: Error) => {
    problem = `The bridge could not listen on 127.0.0.1:${opts.port} (${err.message}). Another RONA MCP server may be running; set RONA_MCP_PORT and the same port in RONA Settings > Claude Code.`
    console.error(`[rona-mcp] ${problem}`)
  })
  const mcp = new McpServer({ name: "rona", version: VERSION })
  let last: Record<string, unknown> | null = null
  const ctx: ToolContext = { mcp, bridge, bridgeProblem: () => problem, remember: p => (last = p) }
  registerReadTools(ctx)
  registerMarksTool(ctx)
  registerEditTools(ctx)
  registerExportTool(ctx)

  mcp.registerResource(
    "project",
    "rona://project",
    {
      title: "Open RONA project",
      description: "Summary of the open project (or the last one read from disk)",
      mimeType: "application/json"
    },
    async uri => {
      const hello = bridge.hello()
      const data = last ?? { tab_connected: hello !== null, project: hello?.project ?? null }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ tab_connected: hello !== null, ...data })
          }
        ]
      }
    }
  )

  mcp.registerPrompt(
    "cull_and_export_picks",
    {
      title: "Cull and export picks",
      description: "Go through the photos, mark the best ones as picks, and export them.",
      argsSchema: {
        min_rating: z.string().optional().describe("Lowest rating that counts, 0-5"),
        format: z.string().optional().describe("jpeg, png or tiff")
      }
    },
    ({ min_rating, format }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Use the rona tools. 1) list_photos (min_rating ${min_rating ?? "4"}) and flag every photo that qualifies as a pick with set_marks (flag "pick"); leave the rest alone. 2) Show me how many picks there are with a dry_run of export_photos. 3) Export the picks as ${format ?? "jpeg"} next to the originals with export_photos. Report the files written. Do not reset edits or replace files unless I confirm.`
          }
        }
      ]
    })
  )
  return { mcp, bridge }
}
