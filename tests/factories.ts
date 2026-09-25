import { createDefaultEditSettings } from "@/shared/entities/edit-settings"
import type { ImageRecord } from "@/shared/entities/image-record"

/** Minimal valid ImageRecord for tests; override what the test cares about. */
export function makeImageRecord(id: string, over: Partial<ImageRecord> = {}): ImageRecord {
  return {
    id,
    fileName: `${id}.jpg`,
    relativePath: `${id}.jpg`,
    fileSize: 1000,
    mimeType: "image/jpeg",
    dimensions: { width: 6000, height: 4000 },
    captureDate: "2026-01-01T00:00:00.000Z",
    importDate: "2026-01-02T00:00:00.000Z",
    exif: {},
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "0".repeat(16),
    isRaw: false,
    unsupported: false,
    missing: false,
    processed: false,
    ...over
  }
}
