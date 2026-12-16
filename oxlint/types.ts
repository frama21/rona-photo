// The parts of the ESTree / rule-context API the local rules use (oxlint ships no types for its plugin API).

export interface Comment {
  type: string
  value: string
  loc?: unknown
}

export interface AstNode {
  type: string
  parent?: AstNode
  id?: AstNode | null
  name?: string
  kind?: string
  body?: unknown
  expression?: boolean
  params: AstNode[]
  left?: AstNode
  argument?: AstNode
  parameter?: AstNode
  source?: { value?: unknown }
  object?: AstNode
  property?: AstNode
}

export interface SourceCode {
  getCommentsBefore(node: AstNode): Comment[]
  getAllComments(): Comment[]
}

export interface RuleContext {
  filename: string
  sourceCode: SourceCode
  report(descriptor: { node?: AstNode; loc?: unknown; message: string }): void
}

export type Visitors = Record<string, (node: AstNode) => unknown>

export interface Rule {
  meta: { type: string; docs: { description: string } }
  create(context: RuleContext): Visitors
}
