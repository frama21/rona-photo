// set_marks: rating, color label, flag and keywords. In the tab through the app's own actions; without one, into the
// shared catalog on disk.
import { z } from "zod"
import { readProject, writeMarks } from "../disk.ts"
import { parseSetMarks, resolvePhotos } from "../../src/core/entities/mcp-bridge/index.ts"
import { BridgeError } from "../bridge.ts"
import {
  labelSchema,
  placeOf,
  run,
  viaTab,
  withoutProjectPath,
  type ToolContext,
  type ToolExtra
} from "./shared.ts"

/**
 * Registers `set_marks`.
 * @param ctx - The tool context.
 */
export function registerMarksTool(ctx: ToolContext): void {
  ctx.mcp.registerTool(
    "set_marks",
    {
      description:
        "Sets rating (0-5), color label (a preset, none, or a custom lowercase hex like #14b8a6), flag and keywords on photos. Works with a RONA tab, or on a project folder (project_path) by writing the shared catalog. dry_run previews.",
      inputSchema: {
        project_path: z.string().optional().describe("Absolute project folder, used when no tab is connected"),
        photos: z.array(z.string()).min(1).max(5000).describe("Photo ids or paths relative to the project folder"),
        rating: z.number().int().min(0).max(5).optional(),
        label: labelSchema.optional(),
        flag: z.enum(["pick", "reject", "none"]).optional(),
        add_keywords: z.array(z.string()).optional(),
        remove_keywords: z.array(z.string()).optional(),
        dry_run: z.boolean().optional()
      }
    },
    async (args, extra) =>
      run("set_marks", args, async () => {
        const place = await placeOf(ctx, args.project_path)
        const params = withoutProjectPath(args)
        if (place.via === "tab") {
          const data = await viaTab(ctx, "set_marks", params, extra as unknown as ToolExtra)
          return { data, summary: `marks on ${data.changed ?? data.photos} photos` }
        }
        const parsed = parseSetMarks(params)
        if (!parsed.ok) throw new BridgeError("INVALID", parsed.message)
        const project = await readProject(place.root)
        const { found, unknown } = resolvePhotos(project.photos, parsed.value.photos)
        if (found.length === 0)
          throw new BridgeError("NOT_FOUND", `No photo matches: ${unknown.slice(0, 5).join(", ")}`)
        if (parsed.value.dryRun)
          return {
            data: {
              dry_run: true,
              photos: found.length,
              unknown: unknown.length,
              paths: found.slice(0, 20).map(i => i.relativePath)
            },
            summary: `dry run: ${found.length} photos`
          }
        const r = await writeMarks(project, found, parsed.value)
        return {
          data: { changed: r.changed, unknown: unknown.length, skipped_missing_files: r.skipped },
          summary: `marks on ${r.changed} photos (catalog)`,
          auditRoot: project.root
        }
      })
  )
}
