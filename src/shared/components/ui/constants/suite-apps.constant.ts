import type { MessageKey } from "@/shared/i18n/index"
import type { SuiteAppId } from "../types/suite-apps.types"

/** The suite's apps in workflow order (design system: SuiteSwitcher): sort, edit photos, edit video. Each has its own origin. */
export const SUITE_APPS = [
  { id: "nata", name: "NATA", url: "https://nata.frama.my.id", jobKey: "common.suite.job-nata" },
  { id: "rona", name: "RONA", url: "https://rona.frama.my.id", jobKey: "common.suite.job-rona" },
  { id: "kala", name: "KALA", url: "https://kala.frama.my.id", jobKey: "common.suite.job-kala" }
] as const satisfies ReadonlyArray<{ id: string; name: string; url: string; jobKey: MessageKey }>

/** The logo marks on a 256-unit canvas: the frame in the text colour, the piece in the app's own colour token. */
export const SUITE_MARKS: Record<
  SuiteAppId,
  { frame: string; piece: string; pieceColor: string; shift?: string }
> = {
  rona: {
    frame:
      "M57.22 88.45H92.61A74.94 74.94 0 0 0 167.55 163.39V198.78A31.22 31.22 0 0 1 136.33 230H57.22A31.22 31.22 0 0 1 26 198.78V119.67A31.22 31.22 0 0 1 57.22 88.45Z",
    piece: "M105.1 88.45a62.45 62.45 0 1 0 124.9 0a62.45 62.45 0 1 0-124.9 0Z",
    pieceColor: "var(--accent-ember)"
  },
  nata: {
    frame:
      "M72 32 H124 A12 12 0 0 1 136 44 V108 A12 12 0 0 0 148 120 H212 A12 12 0 0 1 224 132 V184 A40 40 0 0 1 184 224 H72 A40 40 0 0 1 32 184 V72 A40 40 0 0 1 72 32 Z",
    piece:
      "M176 20 H224 A12 12 0 0 1 236 32 V80 A12 12 0 0 1 224 92 H176 A12 12 0 0 1 164 80 V32 A12 12 0 0 1 176 20 Z",
    pieceColor: "var(--accent-teal)",
    shift: "translate(-6 2)"
  },
  kala: {
    frame:
      "M81 44H121A7 7 0 0 1 128 51V205A7 7 0 0 1 121 212H81A37 37 0 0 1 44 175V81A37 37 0 0 1 81 44ZM189 44H189A23 23 0 0 1 212 67V189A23 23 0 0 1 189 212H189A7 7 0 0 1 182 205V51A7 7 0 0 1 189 44Z",
    piece: "M155 14H155A15 15 0 0 1 170 29V227A15 15 0 0 1 155 242H155A15 15 0 0 1 140 227V29A15 15 0 0 1 155 14Z",
    pieceColor: "var(--accent-blue)"
  }
}
