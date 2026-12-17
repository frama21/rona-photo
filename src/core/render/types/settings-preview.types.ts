import type { ImageRecord } from "@/core/entities/image-record"
import type { EditSource } from "./edit-source.types"
import type { GpuPreference } from "./renderer.types"

/** What the settings preview renderer needs from its owner. */
export interface SettingsPreviewDeps {
  /** Backend preference of the offscreen renderer. */
  gpuPreference(): GpuPreference
  /** The open project, or null. */
  projectId(): string | null
  /** The photo's edit source (`EditSourceLoader.load`). */
  loadSource(image: ImageRecord): Promise<EditSource | null>
}
