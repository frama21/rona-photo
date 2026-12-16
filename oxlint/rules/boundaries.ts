// Replaces `boundaries/element-types` and `boundaries/entry-point` (ADR-0020): layer direction and module entries.
import { ALLOWED, MODULE_ENTRIES, elementOf, relPath, resolveSpecifier, sourceOf } from "../structure.config.ts"
import type { AstNode, Rule, RuleContext, Visitors } from "../types.ts"

/**
 * Visitors that run `check` on every static import / re-export (dynamic `import()` is not checked, as with the old eslint-plugin-boundaries setup).
 * @param check - Called with the node.
 * @returns The visitor map.
 */
const onImports = (check: (node: AstNode) => void): Visitors => ({
  ImportDeclaration: check,
  ExportNamedDeclaration: check,
  ExportAllDeclaration: check
})

export const elementTypes: Rule = {
  meta: { type: "problem", docs: { description: "Dependency direction between app, modules, core and shared." } },
  create(context: RuleContext) {
    const from = elementOf(relPath(context.filename))
    if (!from) return {}
    return onImports(node => {
      const source = sourceOf(node)
      const target = source === undefined ? undefined : resolveSpecifier(source, context.filename)
      const to = target === undefined ? undefined : elementOf(target)
      if (!to) return
      const same = from.type === "module" && to.type === "module" && from.module === to.module
      const ok = ALLOWED[from.type].includes(to.type) || (same && ALLOWED[from.type].includes("module:same"))
      if (!ok)
        context.report({
          node,
          message: `A ${from.type} file must not import a ${to.type} element ("${source}").`
        })
    })
  }
}

export const entryPoint: Rule = {
  meta: {
    type: "problem",
    docs: { description: "A module is reached only through index.ts, routes.ts or i18n/*.ts." }
  },
  create(context: RuleContext) {
    const from = elementOf(relPath(context.filename))
    return onImports(node => {
      const source = sourceOf(node)
      const target = source === undefined ? undefined : resolveSpecifier(source, context.filename)
      const to = target === undefined ? undefined : elementOf(target)
      if (!from || to?.type !== "module" || (from?.type === "module" && from.module === to.module)) return
      const base = (target ?? "")
        .split("/")
        .slice(3)
        .join("/")
        .replace(/(^|\/)index$/, "")
      const candidates = base ? [base, `${base}.ts`, `${base}/index.ts`] : ["index.ts"]
      if (!candidates.some(c => MODULE_ENTRIES.some(re => re.test(c))))
        context.report({
          node,
          message: `Import a module only through its entry (index.ts, routes.ts, i18n/*.ts): "${source}".`
        })
    })
  }
}

/** The engine's five doors (ADR-0058) and the one file that forwards core's general helpers. */
const BEHIND_A_DOOR = /^@\/core\/(edit|render|export|project|ai)\//
const HELPERS_FORWARDER = "src/shared/helpers/core.helpers.ts"

export const coreDoor: Rule = {
  meta: { type: "problem", docs: { description: "Code outside core imports an engine through its door." } },
  create(context: RuleContext): Visitors {
    const rel = relPath(context.filename)
    if (
      rel.startsWith("src/core/") ||
      !rel.startsWith("src/") ||
      /\/tests?\//.test(rel) ||
      rel.startsWith("src/test/")
    )
      return {}
    const check = (node: AstNode) => {
      const source = String(node.source?.value ?? "")
      // A dynamic import() of a file stays allowed: it is how a heavy part is kept out of the first load.
      if (BEHIND_A_DOOR.test(source))
        context.report({ node, message: `Import from the engine's door ("@/core/<engine>"), not "${source}".` })
      else if (source.startsWith("@/core/helpers") && rel !== HELPERS_FORWARDER)
        context.report({ node, message: 'Use core\'s general helpers through "@/shared/helpers".' })
    }
    return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check }
  }
}
