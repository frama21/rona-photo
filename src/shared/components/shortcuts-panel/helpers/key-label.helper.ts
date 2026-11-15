/**
 * Display text for a key (arrows as symbols, Space spelled out).
 * @param key - The KeyboardEvent key.
 * @returns The label.
 */
export function keyLabel(key: string): string {
  switch (key) {
    case "ArrowLeft":
      return "←"
    case "ArrowRight":
      return "→"
    case "ArrowUp":
      return "↑"
    case "ArrowDown":
      return "↓"
    case " ":
      return "Space"
    default:
      return key.length === 1 ? key.toUpperCase() : key
  }
}
