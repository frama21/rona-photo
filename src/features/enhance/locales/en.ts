/**
 * English messages of `enhance`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "ai.enhancement-dialog.applied-to-the-raw": "Applied to the RAW pixels; existing edits are preserved on top.",
  "ai.enhancement-dialog.bake-one-ai-enhancement":
    "Bake one AI enhancement in. The result is saved as a best-effort .DNG.",
  "ai.enhancement-dialog.count":
    "{count, plural, one {# RAW photo will be enhanced} other {# RAW photos will be enhanced}}",
  "ai.enhancement-dialog.count-none": "No RAW photos selected",
  "ai.enhancement-dialog.caption-denoise": "Denoise, {strength}%",
  "ai.enhancement-dialog.caption-superres": "Super-resolution, {scale}×",
  "ai.enhancement-dialog.caption-first-of": ", first of {count}",
  "ai.enhancement-dialog.denoise-desc": "Remove sensor noise while keeping detail.",
  "ai.enhancement-dialog.superres-desc": "Upscale resolution and recover detail.",
  "ai.enhancement-dialog.duplicate": "Duplicate",
  "ai.enhancement-dialog.duplicate-many": "Keeps the originals and adds enhanced copies.",
  "ai.enhancement-dialog.enhancement": "Enhancement",
  "ai.enhancement-dialog.output": "Output",
  "ai.enhancement-dialog.replace": "Replace",
  "ai.enhancement-dialog.replace-many": "Overwrites these photos with the enhanced versions.",
  "ai.enhancement-dialog.run": "Enhance",
  "ai.enhancement-dialog.run-many": "Enhance {count}",
  "ai.enhancement-dialog.select-an-enhancement-to": "Select an enhancement to configure it.",
  "ai.enhancement-dialog.skipped": "{count, plural, one {# non-RAW file skipped} other {# non-RAW files skipped}}",
  "ai.enhancement-dialog.this-device-may-take":
    "This device may take several minutes per photo. You can keep working — progress and Cancel are in the status bar."
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    enhance: typeof en
  }
}
