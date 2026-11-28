// Replaces the `jsdoc/require-jsdoc`, `jsdoc/check-param-names` and `jsdoc/no-types` rules that oxlint does not ship.
// Parameter documentation itself (`require-param`, `require-returns`, ...) is oxlint's native `jsdoc` plugin.
import { relPath } from "../structure.config.js"

/**
 * The statement a JSDoc block is attached to for a function node.
 * @param fn - Function node.
 * @returns The node whose leading comment documents the function.
 */
const anchor = fn => {
  let node = fn
  if (fn.type !== "FunctionDeclaration") {
    const parent = fn.parent
    if (parent?.type === "VariableDeclarator") node = parent.parent
    else if (["Property", "MethodDefinition", "PropertyDefinition"].includes(parent?.type)) node = parent
  }
  const outer = node.parent
  return outer?.type === "ExportNamedDeclaration" || outer?.type === "ExportDefaultDeclaration" ? outer : node
}

/**
 * The JSDoc block documenting a function.
 * @param sourceCode - ESLint-style source code object.
 * @param fn - Function node.
 * @returns The `/** ... *\/` comment right before the function, if any.
 */
const docOf = (sourceCode, fn) => {
  // Line comments in between (`// prettier-ignore`, `// NOSONAR`) do not detach the block.
  return sourceCode.getCommentsBefore(anchor(fn)).findLast(c => c.type === "Block" && c.value.startsWith("*"))
}

/**
 * Identifier name of a parameter.
 * @param param - Parameter node.
 * @returns The name, or undefined for a destructured parameter.
 */
const paramName = param => {
  if (param.type === "Identifier") return param.name
  if (param.type === "AssignmentPattern") return paramName(param.left)
  if (param.type === "RestElement") return paramName(param.argument)
  if (param.type === "TSParameterProperty") return paramName(param.parameter)
  return undefined // destructured: any root name is fine (checkDestructured: false)
}

/**
 * Names after `@param`, without types, brackets, defaults and nested `a.b` entries.
 * @param comment - JSDoc comment.
 * @returns Documented parameter names in order.
 */
const documentedNames = comment =>
  [...comment.value.matchAll(/@param\s+(?:\{[^}]*\}\s+)?(\[[^\]]*\]|\S+)/g)]
    .map(m =>
      m[1]
        .replace(/^\[|\]$/g, "")
        .replace(/=.*$/, "")
        .replace(/^\.\.\./, "")
    )
    .filter(name => !name.includes("."))

/** Names starting with a capital are React components: exempt, like in the old ESLint contexts. */
const isComponent = name => /^[A-Z]/.test(name ?? "")

/**
 * Whether a function node is one the rule applies to: named non-component declarations, non-component variables
 * holding an arrow or function expression, and class methods other than constructor/getters/setters.
 * @param fn - Function node.
 * @returns True when it needs a JSDoc block.
 */
const needsDoc = fn => {
  const parent = fn.parent
  if (fn.type === "FunctionDeclaration") return !isComponent(fn.id?.name)
  if (parent?.type === "VariableDeclarator") return !isComponent(parent.id?.name)
  return parent?.type === "MethodDefinition" && !["constructor", "get", "set"].includes(parent.kind)
}

const FUNCTIONS = ["FunctionDeclaration", "ArrowFunctionExpression", "FunctionExpression"]

/**
 * Visitors that run `check(fn, doc, returnsValue)` on every in-scope function that has a JSDoc block.
 * @param context - Rule context.
 * @param check - Called per documented function; `returnsValue` is true for `return x` or an expression body.
 * @returns The visitor map.
 */
const onDocumented = (context, check) => {
  const rel = relPath(context.filename)
  if (!/\.(ts|tsx|mjs|js)$/.test(rel) || rel.endsWith(".d.ts")) return {}
  const stack = []
  const visitors = { ReturnStatement: node => node.argument && stack.length && (stack.at(-1).returns = true) }
  for (const type of FUNCTIONS) {
    visitors[type] = fn => stack.push({ fn, returns: fn.type === "ArrowFunctionExpression" && fn.expression })
    visitors[`${type}:exit`] = () => {
      const { fn, returns } = stack.pop()
      const doc = fn.body && needsDoc(fn) && docOf(context.sourceCode, fn)
      if (doc) check(fn, doc, returns)
    }
  }
  return visitors
}

export const requireParam = {
  meta: {
    type: "suggestion",
    docs: { description: "Every named parameter has a @param tag (destructured roots excepted)." }
  },
  create: context =>
    onDocumented(context, (fn, doc) => {
      const documented = documentedNames(doc)
      for (const param of fn.params) {
        const name = paramName(param)
        if (name && name !== "this" && !documented.includes(name))
          context.report({ node: param, message: `Missing JSDoc @param "${name}" declaration.` })
      }
    })
}

export const requireReturns = {
  meta: { type: "suggestion", docs: { description: "A function that returns a value has a @returns tag." } },
  create: context =>
    onDocumented(context, (fn, doc, returns) => {
      if (returns && !/@returns?\b/.test(doc.value))
        context.report({ node: fn.id ?? fn, message: "Missing JSDoc @returns declaration." })
    })
}

export const requireJsdoc = {
  meta: {
    type: "suggestion",
    docs: { description: "Named non-component functions and methods have a JSDoc block." }
  },
  create(context) {
    const rel = relPath(context.filename)
    if (!/\.(ts|tsx|mjs|js)$/.test(rel) || rel.endsWith(".d.ts")) return {}
    const check = node => {
      if (!node.body || !needsDoc(node) || docOf(context.sourceCode, node)) return
      context.report({ node: node.id ?? node, message: "Missing JSDoc comment." })
    }
    return { FunctionDeclaration: check, ArrowFunctionExpression: check, FunctionExpression: check }
  }
}

/** `jsdoc/no-types`: types stay in TypeScript, so `@param {T}` / `@returns {T}` are not written. */
export const noJsdocTypes = {
  meta: {
    type: "suggestion",
    docs: { description: "No {types} in @param / @returns tags (TypeScript owns types)." }
  },
  create(context) {
    return {
      Program() {
        for (const c of context.sourceCode.getAllComments())
          if (c.type === "Block" && c.value.startsWith("*") && /@(param|returns?|arg|argument)\s+\{/.test(c.value))
            context.report({
              loc: c.loc,
              message: "Do not put a {type} in JSDoc tags; TypeScript carries the types."
            })
      }
    }
  }
}

export const checkParamNames = {
  meta: { type: "problem", docs: { description: "@param names match the signature." } },
  create(context) {
    const check = node => {
      const comment = docOf(context.sourceCode, node)
      if (!comment) return
      const documented = documentedNames(comment)
      documented.forEach((name, i) => {
        const param = node.params[i]
        const actual = param && paramName(param)
        if (!param) context.report({ node, message: `@param "${name}" does not exist in the signature.` })
        else if (actual !== undefined && actual !== name)
          context.report({ node, message: `Expected @param names to be "${actual}". Got "${name}".` })
      })
    }
    return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check }
  }
}
