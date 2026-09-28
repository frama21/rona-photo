/** Shared by the Enhancement dialog and the mobile Detail ▸ AI tab: run an enhancement in the background, probe models. */
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { enhanceImages } from "./enhance-image.helper"
import type { EnhanceMode, EnhanceOption } from "@/shared/services/enhance/types/enhance-image.types"

/**
 * The toast after a batch enhancement finishes or is cancelled.
 * @param cancelled - Whether the user cancelled.
 * @param done - Photos enhanced.
 * @param failed - Photos that failed.
 */
function toastOutcome(cancelled: boolean, done: number, failed: number): void {
  if (cancelled) {
    toast({
      type: "info",
      title: t("ai.enhancement-dialog.enhancement-cancelled"),
      description: done > 0 ? `${done} done before cancelling.` : undefined
    })
    return
  }
  // A single photo takes "Enhancement complete", so the counted title is always plural.
  toast({
    type: failed > 0 ? "info" : "success",
    title: done === 1 ? "Enhancement complete" : `Enhanced ${done} photos`,
    description: failed > 0 ? `${failed} failed` : undefined
  })
}

/**
 * Runs a batch enhancement in the background (the dialog closes first, so the
 * user keeps editing). Progress + a ✕ to cancel live in the status bar.
 * @param rawTargets - The RAW photos to enhance.
 * @param option - Denoise strength or super-resolution scale.
 * @param mode - Add new photos or replace the originals.
 */
export async function executeEnhancement(
  rawTargets: ImageRecord[],
  option: EnhanceOption,
  mode: EnhanceMode
): Promise<void> {
  const status = useAppStore.getState().status
  const opId = `enhance-batch-${Date.now()}`
  const controller = new AbortController()
  const n = rawTargets.length
  status.startOperation(opId, `Enhancing ${n} photo${n === 1 ? "" : "s"}…`)
  registerOperationCancel(opId, () => controller.abort())
  status.markCancellable(opId)

  try {
    const result = await enhanceImages(rawTargets, option, mode, {
      signal: controller.signal,
      onProgress: (frac, name) =>
        status.updateOperation(opId, Math.round(frac * 100), name ? `Enhancing ${name}…` : undefined)
    })

    if (result.modelMissing) {
      status.failOperation(opId, "model not installed")
      toast({
        type: "error",
        title: t("ai.enhancement-dialog.ai-model-not-installed"),
        description: t("ai.enhancement-dialog.add-model", { model: result.modelName ?? "" })
      })
      return
    }

    status.completeOperation(opId)
    const done = result.succeeded.length
    if (done > 0) {
      const catalog = useAppStore.getState().catalog
      catalog.selectImage(result.succeeded[0])
    }
    toastOutcome(result.cancelled, done, result.failed)
  } catch (err) {
    status.failOperation(opId, errorMessage(err))
    toast({
      type: "error",
      title: t("ai.enhancement-dialog.enhancement-failed"),
      description: errorMessage(err)
    })
  } finally {
    unregisterOperationCancel(opId)
  }
}

/**
 * Whether a model file is served.
 * @param name - The model name.
 * @returns True when it is.
 */
export async function probeModel(name: string): Promise<boolean> {
  try {
    const res = await fetch(`/models/${name}.onnx`, { method: "HEAD" })
    return res.ok
  } catch {
    return false
  }
}
