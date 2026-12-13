import type { Bullet } from "../../types/changelog.types"
import { InlineText } from "./InlineText"

/** A group's bullets, with their nested bullets. */
export function BulletList({ bullets, nested = false }: { bullets: Bullet[]; nested?: boolean }) {
  return (
    <ul className={nested ? "mt-1 space-y-1" : "space-y-1.5"}>
      {bullets.map((b, i) => (
        <li key={i} className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
          <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-border" />
          <div className="min-w-0">
            <InlineText nodes={b.inline} />
            {b.children.length > 0 && <BulletList bullets={b.children} nested />}
          </div>
        </li>
      ))}
    </ul>
  )
}
