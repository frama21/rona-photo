import type { EditSettings } from "@/shared/entities/edit-settings/index"

/** What a gallery tile shows: the photo rendered with `settings` laid over its current edit (a preset or a LUT). */
export interface Look {
  id: string
  name: string
  settings: Partial<EditSettings>
}
