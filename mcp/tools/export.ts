// export_photos: renders photos with their edits into the project folder (next to each original, or a folder inside the
// project). Replacing an existing file asks the person first.
import { z } from "zod"
import { confirm } from "../confirm.ts"
import { placeOf, run, viaTab, type ToolContext, type ToolExtra } from "./shared.ts"
import { BridgeError } from "../bridge.ts"

/**
 * Registers `export_photos`.
 * @param ctx - The tool context.
 */
export function registerExportTool(ctx: ToolContext): void {
  ctx.mcp.registerTool(
    "export_photos",
    {
      description:
        "Exports photos (with their edits) as JPEG, PNG or TIFF into the project folder: next to each original (named <name>-edit) or into a folder inside the project. The export is recorded in the shared catalog with a link to its source. Replacing an existing file asks the person to confirm. dry_run lists the files.",
      inputSchema: {
        photos: z.array(z.string()).min(1).max(5000).describe("Photo ids or paths relative to the project folder"),
        format: z.enum(["jpeg", "png", "tiff"]).optional().describe("Default jpeg"),
        quality: z.number().int().min(1).max(100).optional().describe("JPEG quality"),
        long_edge: z
          .number()
          .int()
          .min(16)
          .max(32000)
          .optional()
          .describe("Resize so the long edge is this many pixels"),
        target: z.enum(["next_to_original", "folder"]).optional().describe("Default next_to_original"),
        folder: z
          .string()
          .optional()
          .describe("For target folder: a path inside the project folder, e.g. exports/web"),
        dry_run: z.boolean().optional()
      }
    },
    async (args, extra) =>
      run("export_photos", args, async () => {
        const place = await placeOf(ctx, undefined)
        if (place.via !== "tab") throw new BridgeError("NO_TAB", "Exporting needs RONA open with the project")
        const plan = await viaTab(ctx, "export_photos", { ...args, dry_run: true }, extra as unknown as ToolExtra)
        if (args.dry_run) return { data: plan, summary: "dry run" }
        const overwrites = (plan.overwrites as string[]) ?? []
        let allow = false
        if (overwrites.length > 0) {
          await confirm(
            ctx.mcp.server,
            `Replace ${overwrites.length} existing file${overwrites.length === 1 ? "" : "s"}? (${overwrites.slice(0, 3).join(", ")}${overwrites.length > 3 ? ", ..." : ""})`
          )
          allow = true
        }
        const data = await viaTab(
          ctx,
          "export_photos",
          { ...args, dry_run: false, allow_overwrite: allow },
          extra as unknown as ToolExtra
        )
        return { data, summary: `exported ${data.exported}` }
      })
  )
}
