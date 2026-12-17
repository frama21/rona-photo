// Parsing for the guard scripts with TypeScript 7's API. It lives under `typescript/unstable/`, so a TypeScript upgrade
// may change it. The compiler runs as a child process: give it many files in one call, not one call per file in a loop.
import { SyntaxKind, type ImportClause, type Node, type SourceFile } from "typescript/unstable/ast"
// The async client: the sync one reads the child's pipe handles directly, which bun does not have.
import { API } from "typescript/unstable/async"
import { createVirtualFileSystem } from "typescript/unstable/fs"

/** A text to parse; the name only picks the syntax (`.ts`, `.d.ts`, anything else is TSX). */
export interface Source {
  file: string
  text: string
}

/**
 * Parses texts in one compiler process, which is closed before returning.
 * @param sources - The files.
 * @returns One syntax tree per source, in order; `text` and node positions match the given text.
 */
export async function parseSources(sources: readonly Source[]): Promise<SourceFile[]> {
  if (!sources.length) return []
  const names = sources.map((s, i) => `/p/${i}${/(\.d)?\.ts$/.exec(s.file)?.[0] ?? ".tsx"}`)
  const files: Record<string, string> = Object.fromEntries(sources.map((s, i) => [names[i], s.text]))
  files["/p/tsconfig.json"] = JSON.stringify({
    compilerOptions: { jsx: "preserve", noLib: true, noResolve: true, types: [] },
    files: names
  })
  const api = new API({ fs: createVirtualFileSystem(files), cwd: "/p" })
  try {
    const [project] = (await api.updateSnapshot({ openProjects: ["/p/tsconfig.json"] })).getProjects()
    return await Promise.all(
      sources.map(async (s, i) => {
        const sf = await project.program.getSourceFile(names[i])
        // Callers cut and splice their own text by node positions, so a different text must not pass. The API's decoder
        // drops a leading byte order mark from `text` although positions count it, so that one is put back.
        const bom = s.text.startsWith("\uFEFF")
        if (sf?.text !== (bom ? s.text.slice(1) : s.text))
          throw new Error(`ts-parse: ${s.file} was not parsed as given`)
        if (bom) Object.defineProperty(sf, "text", { value: s.text })
        return sf
      })
    )
  } finally {
    await api.close()
  }
}

/**
 * Parses one text (starts a compiler process: use `parseSources` for many).
 * @param file - Its name.
 * @param text - The text.
 * @returns The syntax tree.
 */
export const parse = async (file: string, text: string): Promise<SourceFile> =>
  (await parseSources([{ file, text }]))[0]

/**
 * Whether a node carries a modifier keyword.
 * @param node - The node.
 * @param kind - The keyword.
 * @returns True when it does.
 */
export const hasModifier = (node: Node, kind: SyntaxKind): boolean =>
  !!(node as Node & { modifiers?: readonly Node[] }).modifiers?.some(m => m.kind === kind)

/**
 * Whether an import clause is `import type …`.
 * @param clause - The clause, if the import has one.
 * @returns True for a type-only clause.
 */
export const isTypeOnlyClause = (clause: ImportClause | undefined): boolean =>
  clause?.phaseModifier === SyntaxKind.TypeKeyword
