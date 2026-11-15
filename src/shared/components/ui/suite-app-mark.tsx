import { SUITE_MARKS } from "./constants/suite-apps.constant"
import type { SuiteAppId } from "./types/suite-apps.types"

/** One app's logo mark (design system: SuiteMark), decorative: the caller names the app. */
export function SuiteAppMark({ app, size = 16 }: Readonly<{ app: SuiteAppId; size?: number }>) {
  const m = SUITE_MARKS[app]
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      <g transform={m.shift}>
        <path d={m.frame} fill="currentColor" />
        <path d={m.piece} fill={m.pieceColor} />
      </g>
    </svg>
  )
}
