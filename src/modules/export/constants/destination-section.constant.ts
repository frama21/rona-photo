import type { ExportDestinationKind } from "../types/export.types"

export const HELP: Record<ExportDestinationKind, string> = {
  folder: "All photos are written here — you are asked once, not per photo.",
  source: "Each photo is written next to its original file.",
  downloads: "Files go to your browser's download folder."
}
