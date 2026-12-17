// Edit tools, all through the open tab (the app's own actions, so the screen changes and the app's undo applies):
// list_presets, apply_preset, set_adjustments, reset_edits (confirmed), undo.
import { z } from "zod"
import { confirm } from "../confirm.ts"
import { placeOf, run, viaTab, type ToolContext, type ToolExtra } from "./shared.ts"
import { BridgeError } from "../bridge.ts"

const photos = z
  .array(z.string())
  .min(1)
  .max(5000)
  .describe("Photo ids or paths relative to the project folder (see list_photos)")
const dryRun = z.boolean().optional().describe("Only say what would change")

/**
 * A tab call; the edit tools need the app, so a folder path alone is not enough.
 * @param ctx - The tool context.
 * @returns Resolves when a tab with a project is there.
 */
async function needTab(ctx: ToolContext): Promise<void> {
  const place = await placeOf(ctx, undefined)
  if (place.via !== "tab") throw new BridgeError("NO_TAB", "This needs RONA open with the project")
}

/**
 * Registers the edit tools.
 * @param ctx - The tool context.
 */
export function registerEditTools(ctx: ToolContext): void {
  const tab = async (method: string, params: Record<string, unknown>, extra: unknown) => {
    await needTab(ctx)
    return viaTab(ctx, method, params, extra as ToolExtra)
  }

  ctx.mcp.registerTool(
    "list_presets",
    { description: "The presets RONA can apply: built-in ones and the project's own.", inputSchema: {} },
    async (_args, extra) =>
      run("list_presets", {}, async () => {
        const data = await tab("list_presets", {}, extra)
        return { data, summary: `${(data.presets as unknown[]).length} presets` }
      })
  )

  ctx.mcp.registerTool(
    "apply_preset",
    {
      description: "Applies a preset (by id or name) to photos. One history step per photo; undo takes it back.",
      inputSchema: { photos, preset: z.string().describe("Preset id or name (see list_presets)"), dry_run: dryRun }
    },
    async (args, extra) =>
      run("apply_preset", args, async () => {
        const data = await tab("apply_preset", args, extra)
        return { data, summary: (data.preset as string | undefined) ?? "preset" }
      })
  )

  ctx.mcp.registerTool(
    "set_adjustments",
    {
      description:
        'Sets adjustments on photos from a partial settings object, e.g. {"exposure": 0.5, "vignette": {"amount": -20}}. Values are clamped to each slider\'s range. Nested objects merge.',
      inputSchema: { photos, settings: z.record(z.string(), z.unknown()), dry_run: dryRun }
    },
    async (args, extra) =>
      run("set_adjustments", args, async () => {
        const data = await tab("set_adjustments", args, extra)
        return { data, summary: "adjusted" }
      })
  )

  ctx.mcp.registerTool(
    "reset_edits",
    {
      description:
        "Throws away every edit on photos (back to the untouched look). Asks the person to confirm first.",
      inputSchema: { photos, dry_run: dryRun }
    },
    async (args, extra) =>
      run("reset_edits", args, async () => {
        const plan = await tab("reset_edits", { ...args, dry_run: true }, extra)
        if (args.dry_run) return { data: plan, summary: "dry run" }
        const n = Number(plan.with_edits ?? 0)
        if (n === 0)
          return { data: { reset: 0, note: "None of those photos has edits" }, summary: "nothing to reset" }
        await confirm(
          ctx.mcp.server,
          `Reset all edits on ${n} photo${n === 1 ? "" : "s"}? (Undo can bring them back.)`
        )
        const data = await tab("reset_edits", { ...args, dry_run: false }, extra)
        return { data, summary: `reset ${data.reset} photos` }
      })
  )

  ctx.mcp.registerTool(
    "undo",
    { description: "Takes back the last change the AI agent made to photo edits in the app.", inputSchema: {} },
    async (_args, extra) =>
      run("undo", {}, async () => {
        const data = await tab("undo", {}, extra)
        return { data, summary: (data.undone as string | undefined) ?? "undo" }
      })
  )
}
