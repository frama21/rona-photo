// core is plain TypeScript: what only a bundler understands is handed in by the app (ADR-0058).
import { relPath } from "../structure.config.ts"
import type { AstNode, Rule, RuleContext, Visitors } from "../types.ts"

const MESSAGE =
  "core must not rely on the bundler (?url, ?worker, import.meta.env): the app passes it in (ADR-0058)."

export const noBundlerSyntax: Rule = {
  meta: { type: "problem", docs: { description: "No asset-suffix imports and no import.meta.env in core." } },
  create(context: RuleContext): Visitors {
    if (/\/tests\//.test(relPath(context.filename))) return {}
    const report = (node: AstNode) => context.report({ node, message: MESSAGE })
    const imported = (node: AstNode) => {
      if (/\?(url|raw|worker|inline)\b/.test(String(node.source?.value))) report(node)
    }
    return {
      ImportDeclaration: imported,
      ImportExpression: imported,
      MemberExpression(node: AstNode) {
        if (node.object?.type === "MetaProperty" && node.property?.name === "env") report(node)
      }
    }
  }
}
