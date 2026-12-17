import { nodeKey } from "../../helpers"
import type { Inline } from "../../types"

/** One line of changelog text: bold, italic, code and https links as elements (never HTML). */
export function InlineText({ nodes }: Readonly<{ nodes: Inline[] }>) {
  return (
    <>
      {nodes.map(n => {
        switch (n.kind) {
          case "text":
            return n.text
          case "code":
            return (
              <code key={nodeKey(n)} className="rounded bg-surface-raised px-1 py-0.5 font-mono text-[0.85em]">
                {n.text}
              </code>
            )
          case "bold":
            return (
              <strong key={nodeKey(n)} className="font-semibold text-foreground">
                <InlineText nodes={n.children} />
              </strong>
            )
          case "italic":
            return (
              <em key={nodeKey(n)}>
                <InlineText nodes={n.children} />
              </em>
            )
          case "link":
            return n.href ? (
              <a
                key={nodeKey(n)}
                href={n.href}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-sm text-accent-strong underline underline-offset-2"
              >
                <InlineText nodes={n.children} />
              </a>
            ) : (
              <InlineText key={nodeKey(n)} nodes={n.children} />
            )
        }
      })}
    </>
  )
}
