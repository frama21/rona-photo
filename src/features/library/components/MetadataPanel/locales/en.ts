/**
 * English messages of `library/components/MetadataPanel`. Keys are `area.part.name`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every `locales/en.ts` and `MessageCatalog` types them (ADR-0020).
 */
export const en = {
  "metadata.file-section.from": "From",
  "metadata.file-section.source-file-is-missing": "Source file is missing",
  "metadata.info-section.format-hint": "Latitude, longitude in decimal degrees.",
  "metadata.info-section.from-camera": "From the camera. Editing overrides it; clearing restores it.",
  "metadata.info-section.location": "Location",
  "metadata.info-section.location-error": "Enter latitude and longitude, e.g. -8.409518, 115.188919",
  "metadata.info-section.manual": "Manually set. Clear the field to restore the camera reading.",
  "metadata.keyword-sets-block.add-keywords-then-save":
    "Add keywords, then save them as a reusable set for one-click tagging.",
  "metadata.keyword-sets-block.apply": "Apply {keyword}",
  "metadata.keyword-sets-block.apply-all": "Apply all",
  "metadata.keyword-sets-block.confirm-delete": "Delete keyword set “{name}”?",
  "metadata.keyword-sets-block.default-name": "Set {number}",
  "metadata.keyword-sets-block.delete": "Delete keyword set {name}",
  "metadata.keyword-sets-block.delete-set": "Delete set",
  "metadata.keyword-sets-block.keyword-sets": "Keyword sets",
  "metadata.keyword-sets-block.keywords-in": "Keywords in {name}",
  "metadata.keyword-sets-block.name-prompt": "Name this keyword set:",
  "metadata.keyword-sets-block.save-current-keywords-as": "Save current keywords as a set",
  "metadata.keywords-section.add-keywords": "Add keywords",
  "metadata.keywords-section.add-keywords-a-b": "Add keywords (a/b/c for hierarchy)…",
  "metadata.keywords-section.keyword-suggestions": "Keyword suggestions",
  "metadata.keywords-section.remove": "Remove keyword {keyword}",
  "metadata.metadata-panel.exif": "EXIF",
  "metadata.metadata-panel.hide-metadata-panel": "Hide metadata panel",
  "metadata.metadata-panel.metadata-panel": "Metadata panel",
  "metadata.metadata-panel.no-image-selected": "No image selected",
  "metadata.metadata-panel.show-metadata-panel": "Show metadata panel"
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    library_MetadataPanel: typeof en
  }
}
