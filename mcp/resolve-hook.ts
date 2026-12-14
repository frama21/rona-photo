// Node module hook: the shared entity code under src/ is written for a bundler (extensionless relative imports).
// This adds the `.ts` / `/index.ts` Node needs, so the MCP server can reuse those pure helpers (catalog rules, the
// bridge contract) instead of copying them. Only relative specifiers of files outside node_modules are touched.
import type { ResolveHook } from "node:module"

export const resolve: ResolveHook = async (specifier, context, next) => {
  const relative = specifier.startsWith("./") || specifier.startsWith("../")
  if (relative && !/\.[cm]?[jt]s$|\.json$/.test(specifier) && !context.parentURL?.includes("/node_modules/")) {
    for (const suffix of [".ts", "/index.ts"]) {
      try {
        return await next(specifier + suffix, context)
      } catch {
        // try the next form
      }
    }
  }
  return next(specifier, context)
}
