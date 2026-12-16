/**
 * AI mask generation (PRD FR-AI-002, Phase 3): Subject / Background masks without a click. The engine (core/ai) finds
 * the subject; here the coverage is stored as a grayscale PNG in the project, referenced by AIMask.bitmapRef.
 * "Background" is just the same subject mask inverted.
 */

import { storage } from "@/core/storage/services"
import { uuid } from "@/shared/helpers"
import { createDefaultMaskAdjustments } from "@/core/entities/edit-settings"
import type { AIMask } from "@/core/entities/masks"
import { subjectCoverage } from "@/core/ai/services"
import { useAppStore } from "@/app/stores"
import { errorMessage } from "@/core/helpers"
import { t } from "@/shared/i18n"
import type { GeneratedMask } from "@/features/develop/components/masking/types"

/**
 * Stores a coverage canvas as a PNG in the project.
 * @param canvas - The coverage canvas.
 * @param projectId - The photo's project.
 * @returns The stored bitmap's reference.
 */
async function saveMaskBitmap(canvas: OffscreenCanvas, projectId: string | null): Promise<string> {
  if (!projectId) throw new Error("No project open")
  const ref = `ai-mask-${uuid()}.png`
  const blob = await canvas.convertToBlob({ type: "image/png" })
  await storage.writeAsset(projectId, "masks", ref, blob)
  return ref
}

/**
 * An AI mask record with neutral adjustments.
 * @param kind - Subject or background.
 * @param name - The mask's label.
 * @param bitmapRef - The stored coverage bitmap.
 * @param existingCount - How many masks the photo already has (for the number).
 * @returns The mask.
 */
function buildMask(kind: AIMask["kind"], name: string, bitmapRef: string, existingCount: number): AIMask {
  return {
    id: uuid(),
    name: `Mask ${existingCount + 1}: ${name}`,
    kind,
    enabled: true,
    invert: false, // background is already inverted into the bitmap itself, see below
    density: 100,
    refineExpand: 0,
    refineSmooth: 0,
    combineMode: "new",
    adjustments: createDefaultMaskAdjustments(),
    bitmapRef
  }
}

/**
 * Creates a Select Subject (or Select Background) mask: detects and segments the subject on-device, stores the coverage and builds the mask.
 * @param bitmap - The photo.
 * @param existingCount - How many masks the photo already has.
 * @param asBackground - Invert the coverage to select the background.
 * @returns The mask and its coverage bitmap.
 */
export async function generateSubjectMask(
  bitmap: ImageBitmap,
  existingCount: number,
  asBackground: boolean
): Promise<GeneratedMask> {
  const { status, catalog } = useAppStore.getState()
  const opId = `ai-mask-${Date.now()}`
  status.startOperation(opId, t(asBackground ? "operation.detecting-background" : "operation.detecting-subject"))
  try {
    const canvas = await subjectCoverage(bitmap, asBackground)
    const ref = await saveMaskBitmap(canvas, catalog.projectId)
    const mask = buildMask(
      asBackground ? "ai-background" : "ai-subject",
      asBackground ? "Background (AI)" : "Subject (AI)",
      ref,
      existingCount
    )
    const maskBitmap = await createImageBitmap(canvas)
    useAppStore.getState().status.completeOperation(opId)
    return { mask, bitmap: maskBitmap }
  } catch (err) {
    useAppStore.getState().status.failOperation(opId, errorMessage(err))
    throw err
  }
}
