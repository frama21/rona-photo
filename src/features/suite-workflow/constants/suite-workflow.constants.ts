/**
 * The four steps; each number takes the logo colour of its app (the `--fill-*` accents). NATA and RONA link to their
 * web apps; KALA is not out yet (design guide README, "Alur kerja suite", 2026-12-14).
 */
export const STEPS: readonly {
  key: "nata" | "rona" | "kala" | "claude"
  fill: string
  here: boolean
  url?: string
  soon?: boolean
}[] = [
  { key: "nata", fill: "bg-[var(--fill-teal)]", here: false, url: "https://nata.frama.my.id" },
  { key: "rona", fill: "bg-[var(--fill-ember)]", here: true, url: "https://rona.frama.my.id" },
  { key: "kala", fill: "bg-[var(--fill-blue)]", here: false, soon: true },
  { key: "claude", fill: "bg-surface-3 !text-fg", here: false }
]
