/**
 * English messages of `develop/components/ai-enhance`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "ai.enhance-panel.denoise-desc": "Cleans up noise, keeps detail",
  "ai.enhance-panel.superres-desc": "Enlarges the photo with more detail",
  "ai.enhance-panel.model-missing": "Model not installed",
  "ai.enhance-panel.raw-only-title": "Works on RAW photos",
  "ai.enhance-panel.raw-only":
    "AI Denoise and Super-Resolution need the sensor data only a RAW file has. Open a RAW photo to use them.",
  "ai.enhance-panel.pick": "Choose an enhancement above",
  "ai.enhance-panel.save-as": "Save as",
  "ai.enhance-panel.new-copy": "New copy",
  "ai.enhance-panel.replace-original": "Replace original",
  "ai.enhance-panel.run-denoise": "Denoise",
  "ai.enhance-panel.run-superres": "Enlarge {scale}×",
  "ai.enhance-panel.running": "Enhancing… progress is shown at the top"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    develop_aiEnhance: typeof en
  }
}
