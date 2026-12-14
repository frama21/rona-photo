/** The four steps; each number takes the logo colour of its app (the `--fill-*` accents). */
export const STEPS = [
  { key: "nata", fill: "bg-[var(--fill-teal)]", here: false },
  { key: "rona", fill: "bg-[var(--fill-ember)]", here: true },
  { key: "kala", fill: "bg-[var(--fill-blue)]", here: false },
  { key: "claude", fill: "bg-surface-3 !text-fg", here: false }
] as const
