export const ZONES = [
  { path: "blacks", label: "Blacks" },
  { path: "shadows", label: "Shadows" },
  { path: "exposure", label: "Exposure" },
  { path: "highlights", label: "Highlights" },
  { path: "whites", label: "Whites" }
] as const

export const KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End"
])
