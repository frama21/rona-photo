// Read tools: get_status, list_photos, get_photo. They run in the tab, or on the project folder without one.
import { z } from "zod"
import { readProject } from "../disk.ts"
import {
  matchesPhotoFilter,
  parseGetPhoto,
  parseListPhotos,
  resolvePhotos,
  summarizePhoto
} from "../../src/core/entities/mcp-bridge/index.ts"
import { BridgeError } from "../bridge.ts"
import { VERSION } from "../version.ts"
import {
  labelSchema,
  placeOf,
  run,
  viaTab,
  withoutProjectPath,
  type ToolContext,
  type ToolExtra
} from "./shared.ts"

const projectPath = z
  .string()
  .optional()
  .describe("Absolute path of the project folder; used when no RONA tab is connected")

/**
 * A parsed value or an `INVALID` error.
 * @param r - A parser result.
 * @returns The value.
 */
function need<T>(r: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!r.ok) throw new BridgeError("INVALID", r.message)
  return r.value
}

/**
 * Registers the read tools.
 * @param ctx - The tool context.
 */
export function registerReadTools(ctx: ToolContext): void {
  ctx.mcp.registerTool(
    "get_status",
    {
      description: "Whether a RONA tab is connected, which project is open, and the versions.",
      inputSchema: { project_path: projectPath }
    },
    async (args, extra) =>
      run("get_status", args, async () => {
        const hello = ctx.bridge.hello()
        const base = {
          server_version: VERSION,
          tab_connected: hello !== null,
          bridge_problem: ctx.bridgeProblem()
        }
        if (hello?.project) {
          const tab = await viaTab(ctx, "get_status", {}, extra as unknown as ToolExtra)
          ctx.remember({ via: "tab", ...tab })
          return { data: { ...base, ...tab }, summary: "tab" }
        }
        if (args.project_path) {
          const p = await readProject(args.project_path)
          const info = {
            via: "disk",
            project: { name: p.name, path: p.root, photos: p.photos.length, catalog: p.catalog.status }
          }
          ctx.remember(info)
          return { data: { ...base, ...info }, summary: `disk: ${p.name}`, auditRoot: p.root }
        }
        return {
          data: { ...base, project: hello ? null : undefined },
          summary: hello ? "tab, no project" : "no tab"
        }
      })
  )

  ctx.mcp.registerTool(
    "list_photos",
    {
      description:
        "Lists the photos of the project with rating, color label (a preset or a custom hex), flag, keywords, short EXIF and whether they have edits. Long lists are paged with limit and offset.",
      inputSchema: {
        project_path: projectPath,
        limit: z.number().int().min(1).max(1000).optional().describe("Page size, default 200"),
        offset: z.number().int().min(0).optional(),
        min_rating: z.number().int().min(0).max(5).optional(),
        flag: z.enum(["pick", "reject", "none"]).optional(),
        label: labelSchema.optional(),
        keyword: z.string().optional(),
        has_edits: z.boolean().optional()
      }
    },
    async (args, extra) =>
      run("list_photos", args, async () => {
        const place = await placeOf(ctx, args.project_path)
        const params = withoutProjectPath(args)
        if (place.via === "tab") {
          const data = await viaTab(ctx, "list_photos", params, extra as unknown as ToolExtra)
          return { data, summary: `${(data.photos as unknown[]).length} of ${data.total} photos` }
        }
        const f = need(parseListPhotos(params))
        const project = await readProject(place.root)
        const all = project.photos.filter(img => matchesPhotoFilter(img, f, img.processed))
        const page = all.slice(f.offset, f.offset + f.limit)
        ctx.remember({
          via: "disk",
          project: { name: project.name, path: project.root, photos: project.photos.length }
        })
        return {
          data: {
            source: project.source,
            total: all.length,
            offset: f.offset,
            photos: page.map(i => summarizePhoto(i, i.processed))
          },
          summary: `${page.length} of ${all.length} photos`,
          auditRoot: project.root
        }
      })
  )

  ctx.mcp.registerTool(
    "get_photo",
    {
      description:
        "One photo in detail: marks, EXIF, what was adjusted, the last history steps. Name it by id or by path.",
      inputSchema: {
        project_path: projectPath,
        photo: z.string().describe("Photo id or path relative to the project folder")
      }
    },
    async (args, extra) =>
      run("get_photo", args, async () => {
        const place = await placeOf(ctx, args.project_path)
        if (place.via === "tab") {
          const data = await viaTab(ctx, "get_photo", { photo: args.photo }, extra as unknown as ToolExtra)
          return { data, summary: String(data.path) }
        }
        const { photo } = need(parseGetPhoto({ photo: args.photo }))
        const project = await readProject(place.root)
        const img = resolvePhotos(project.photos, [photo]).found[0]
        if (!img) throw new BridgeError("NOT_FOUND", `No photo matches: ${photo}`)
        return {
          data: {
            ...summarizePhoto(img, img.processed),
            ...(project.source === "disk-scan" ? { source: "disk-scan" } : {})
          },
          summary: img.relativePath,
          auditRoot: project.root
        }
      })
  )
}
