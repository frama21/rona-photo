import { useEditorStore } from "../stores"

/**
 * Runs slow work for a photo and applies its result only while that photo is still the one open in the editor: the
 * editor actions write to whatever is open, so a late result would otherwise land on another photo.
 * @param photoId - The photo the work is for (`editingImageId` when it starts).
 * @param work - Computes the result.
 * @param apply - Writes it through the editor.
 */
export async function runForPhoto<T>(
  photoId: string | null,
  work: () => Promise<T>,
  apply: (result: T) => void | Promise<void>
): Promise<void> {
  const result = await work()
  if (useEditorStore.getState().editingImageId === photoId) await apply(result)
}
