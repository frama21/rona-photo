/**
 * English messages of `develop/components/edit-panel/components/curve`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "develop.curve.graph": "{mode} curve",
  "develop.curve.point": "Point {n} of {count}",
  "develop.curve.point-value": "Input {input}, output {output}",
  "develop.curve.readout": "Input {input} · Output {output}",
  "develop.curve.hint": "Drag to add a point. Press a point twice to remove it.",
  "develop.curve.hint-parametric": "Drag a region up or down.",
  "develop.curve.splits": "Region edges",
  "develop.curve.region-value": "{region} {value}"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_editPanel_curve: typeof en
  }
}
