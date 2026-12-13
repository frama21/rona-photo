import type { Inline } from "../../types/changelog.types"

/** One line of changelog text: bold, italic, code and https links as elements (never HTML). */
export function InlineText({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.kind) {
          case "text":
            return n.text
          case "code":
            return (
              <code key={i} className="rounded bg-surface-raised px-1 py-0.5 font-mono text-[0.85em]">
                {n.text}
              </code>
            )
          case "bold":
            return (
              <strong key={i} className="font-semibold text-foreground">
                <InlineText nodes={n.children} />
              </strong>
            )
          case "italic":
            return (
              <em key={i}>
                <InlineText nodes={n.children} />
              </em>
            )
          case "link":
            return n.href ? (
              <a
                key={i}
                href={n.href}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-sm text-accent-strong underline underline-offset-2"
              >
                <InlineText nodes={n.children} />
              </a>
            ) : (
              <InlineText key={i} nodes={n.children} />
            )
        }
      })}
    </>
  )
}
