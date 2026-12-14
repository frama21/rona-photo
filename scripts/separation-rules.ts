// One kind per file (owner rule, ADR-0021): the classifier shared by check-separation.ts and split.ts.
// A file's role comes from its name; each top-level declaration gets a kind; a file may only hold its role's kinds.
import ts from "@typescript/typescript6"

/** File roles and the declaration kinds each may hold. `view` is composition only (no hooks, no functions). */
export const ROLES: Record<string, string[]> = {
  view: ["component"],
  component: ["component"],
  constant: ["constant"],
  types: ["type"],
  helper: ["helper"],
  hook: ["hook"],
  // A service may also run module-load setup (a document listener, a store subscription): that is its I/O.
  service: ["service", "helper", "state", "other"],
  store: ["store", "helper", "state"]
}

/** Files outside the rule: entries, registries, catalogues, config, workers, declarations, tests and stories. */
export const EXEMPT = [
  /(^|\/)index\.tsx?$/,
  /(^|\/)routes\.ts$/,
  /\/i18n\/catalogues\/(?:en|id)\.ts$/,
  /\/(?:locales\/(?:en|id)|i18n\/pseudo)\.ts$/,
  /\.config\.ts$/,
  /\.worker\.ts$/,
  /\.d\.ts$/,
  /\/tests?\//,
  /\.(test|spec|stories)\.tsx?$/,
  /^src\/app\/main\.tsx$/,
  /^src\/app\/theme-init\.ts$/, // the pre-paint classic script (compiled by the classicScript plugin)
  /^src\/app\/router\/paths\.ts$/ // the typed-paths registry (the `app-paths` boundaries element)
]

/**
 * The role a file plays, from its name.
 * @param file - Repo-relative path.
 * @returns The role, or null when the file is exempt or not yet classified.
 */
export function roleOf(file: string): string | null {
  if (EXEMPT.some(re => re.test(file))) return null
  if (/\/pages\/[A-Za-z0-9]+Page\.tsx$/.test(file)) return "view"
  if (file.endsWith(".tsx")) return "component"
  if (/\/hooks\/use[A-Z][A-Za-z0-9]*\.ts$/.test(file)) return "hook"
  const m = /\.(constants|types|helpers|service|store)\.ts$/.exec(file)
  return m ? m[1].replace(/s$/, "").replace(/^type$/, "types") : "unclassified"
}

/**
 * PascalCase (a component or type name), not SCREAMING_CASE.
 * @param name - The identifier.
 * @returns True for PascalCase.
 */
const isPascal = (name: string): boolean => /^[A-Z][A-Za-z0-9]*$/.test(name) && !/^[A-Z0-9_]+$/.test(name)
/**
 * A React hook name (`useX`).
 * @param name - The identifier.
 * @returns True for hooks.
 */
const isHook = (name: string): boolean => /^use[A-Z0-9]/.test(name)
/**
 * SCREAMING_CASE (a constant).
 * @param name - The identifier.
 * @returns True for constants.
 */
const isUpper = (name: string): boolean => /^[A-Z][A-Z0-9_]*$/.test(name)

/**
 * Whether an expression is a function (arrow or function expression), possibly wrapped (memo, forwardRef, lazy).
 * @param node - The initializer.
 * @returns True for function-like values.
 */
function isFunctionLike(node: ts.Node | undefined): boolean {
  if (!node) return false
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return true
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText()
    if (/^(React\.)?(memo|forwardRef)$/.test(callee)) return node.arguments.some(isFunctionLike)
  }
  return false
}

/**
 * Whether a call builds a component (`lazy(() => …)`, `React.forwardRef(…)`, `memo(…)`).
 * @param node - The initializer.
 * @returns True when the value is a component.
 */
function isComponentCall(node: ts.Node | undefined): boolean {
  return (
    !!node && ts.isCallExpression(node) && /^(React\.)?(lazy|memo|forwardRef)$/.test(node.expression.getText())
  )
}

/**
 * Kind of one top-level statement (or of each name a variable statement declares).
 * @param stmt - The statement.
 * @param isTsx - Whether the file is TSX (PascalCase functions are components there).
 * @returns `[{ name, kind }]`; `kind` is one of component, constant, type, helper, hook, service, store, state, other.
 */
export function kindsOf(stmt: ts.Statement, isTsx: boolean): { name: string; kind: string }[] {
  if (ts.isImportDeclaration(stmt) || ts.isImportEqualsDeclaration(stmt)) return []
  if (ts.isExportDeclaration(stmt) || ts.isExportAssignment(stmt)) return []
  if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt))
    return [{ name: stmt.name.text, kind: "type" }]
  if (ts.isModuleDeclaration(stmt)) return [] // `declare module` augmentation
  if (ts.isEnumDeclaration(stmt)) return [{ name: stmt.name.text, kind: "constant" }]
  if (ts.isClassDeclaration(stmt)) {
    const name = stmt.name?.text ?? "default"
    // A React class component (error boundaries) is a component, not a service.
    const heritage = stmt.heritageClauses?.map(h => h.getText()).join(" ") ?? ""
    if (isTsx && /\b(React\.)?(Pure)?Component\b/.test(heritage)) return [{ name, kind: "component" }]
    return [{ name, kind: "service" }]
  }
  if (ts.isFunctionDeclaration(stmt)) {
    const name = stmt.name?.text ?? "default"
    return [{ name, kind: functionKind(name, isTsx) }]
  }
  if (ts.isVariableStatement(stmt)) {
    const mutable = (stmt.declarationList.flags & ts.NodeFlags.Let) !== 0
    return stmt.declarationList.declarations.map(d => {
      const name = ts.isIdentifier(d.name) ? d.name.text : d.name.getText()
      return { name, kind: variableKind(name, d.initializer, mutable, isTsx) }
    })
  }
  // `Button.displayName = "Button"` belongs to its component.
  if (ts.isExpressionStatement(stmt) && /^\w+\.displayName\s*=/.test(stmt.getText())) return []
  return [{ name: "(statement)", kind: "other" }]
}

/**
 * Kind of a function by its name: hook, component (PascalCase in TSX) or helper.
 * @param name - The function's name.
 * @param isTsx - Whether the file is TSX.
 * @returns The kind.
 */
function functionKind(name: string, isTsx: boolean): string {
  if (isHook(name)) return "hook"
  if (isTsx && isPascal(name)) return "component"
  return "helper"
}

/**
 * Kind of a value built by a well-known call: a zustand store, a React context or a cva table.
 * @param init - The initializer.
 * @returns The kind, or null when the call is not one of those.
 */
function callKind(init: ts.Expression | undefined): string | null {
  if (!init || !ts.isCallExpression(init)) return null
  const callee = init.expression.getText()
  if (/^create$|^create</.test(callee)) return "store"
  // React contexts are fixed objects: constants.
  if (/^(React\.)?createContext$/.test(callee)) return "constant"
  // Variant tables built with class-variance-authority are style constants.
  if (callee === "cva") return "constant"
  return null
}

/**
 * Kind of one declared variable.
 * @param name - The variable's name.
 * @param init - Its initializer, if any.
 * @param mutable - Whether it is declared with `let`.
 * @param isTsx - Whether the file is TSX.
 * @returns The kind.
 */
function variableKind(name: string, init: ts.Expression | undefined, mutable: boolean, isTsx: boolean): string {
  if (isFunctionLike(init)) return functionKind(name, isTsx)
  if (isTsx && isPascal(name) && isComponentCall(init)) return "component"
  const byCall = callKind(init)
  if (byCall) return byCall
  if (mutable) return "state"
  // An empty object or array is a container filled at runtime (state), like an empty Map — unless its
  // SCREAMING_CASE name declares it a constant (`const NONE = {}`).
  if (init && isEmptyLiteral(init) && !isUpper(name)) return "state"
  // A lower-case object of functions (`storage = { read() {…} }`) is a facade over I/O: a service.
  if (init && !isUpper(name) && isFacade(init)) return "service"
  if (isUpper(name) || !init || isLiteralish(init)) return "constant"
  return "state"
}

/**
 * Whether an initializer is plain data (literals, arrays, objects, `as const`, `new Set/Map` of data).
 * @param node - The initializer.
 * @returns True for data.
 */
function isLiteralish(node: ts.Node): boolean {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))
    return isLiteralish(node.expression)
  if (
    ts.isStringLiteral(node) ||
    ts.isNumericLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateExpression(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    ts.isPrefixUnaryExpression(node) ||
    ts.isBinaryExpression(node)
  )
    return true
  if (ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node)) return true
  // A Set/Map filled with data is a lookup table; an empty one is a container filled at runtime (state).
  if (ts.isNewExpression(node) && /^(Set|Map)$/.test(node.expression.getText()))
    return (node.arguments?.length ?? 0) > 0
  if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) return true
  return false
}

/**
 * Parses a file's source.
 * @param file - Path (for the TSX flag).
 * @param source - The text.
 * @returns The source file node.
 */
export function parse(file: string, source: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
}

/**
 * Rule violations in one file.
 * @param file - Repo-relative path.
 * @param source - The text.
 * @returns One message per violation (empty when clean or exempt).
 */
export function violations(file: string, source: string): string[] {
  const role = roleOf(file)
  if (role === null) return []
  if (role === "unclassified")
    return [`${file}: no kind suffix (.constants/.types/.helpers/.service/.store.ts, hooks/useX.ts)`]
  const sf = parse(file, source)
  const allowed = ROLES[role]
  const out: string[] = []
  for (const stmt of sf.statements)
    for (const { name, kind } of kindsOf(stmt, file.endsWith(".tsx")))
      if (!allowed.includes(kind)) out.push(`${file}: ${kind} "${name}" in a ${role} file`)
  if (role === "view") {
    // Composition only: no hook calls inside the view's components either.
    const calls: string[] = []
    /**
     * Collects hook calls.
     * @param n - Current node.
     */
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && isHook(n.expression.text))
        calls.push(n.expression.text)
      ts.forEachChild(n, visit)
    }
    visit(sf)
    for (const c of new Set(calls))
      out.push(`${file}: hook call ${c}() in a view (move the logic into a component)`)
  }
  return out
}

/**
 * Whether an initializer is an empty object or array literal (possibly `as` / `satisfies`-wrapped).
 * @param node - The initializer.
 * @returns True for `{}` and `[]`.
 */
function isEmptyLiteral(node: ts.Node): boolean {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))
    return isEmptyLiteral(node.expression)
  return (
    (ts.isObjectLiteralExpression(node) && node.properties.length === 0) ||
    (ts.isArrayLiteralExpression(node) && node.elements.length === 0)
  )
}

/**
 * Whether an initializer is an object literal with at least one function member (a method table / facade).
 * @param node - The initializer.
 * @returns True for `{ read() {…} }`, `{ read: () => … }`.
 */
function isFacade(node: ts.Node): boolean {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node))
    return isFacade(node.expression)
  return (
    ts.isObjectLiteralExpression(node) &&
    node.properties.some(
      p =>
        ts.isMethodDeclaration(p) ||
        ts.isGetAccessorDeclaration(p) ||
        (ts.isPropertyAssignment(p) && isFunctionLike(p.initializer))
    )
  )
}
