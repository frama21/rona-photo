import type { ImageRecord } from "@/shared/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { cn } from "@/shared/helpers/cn.helpers"

/**
 * Shows the photo's own large thumbnail at once while the full edit source decodes, then fades out over the first
 * GPU frame (ADR-0024). For a PV2 RAW the thumbnail is already a PV2 rendering, so the handover has no colour jump.
 * The fade is dropped under reduced motion; the layer is absolutely positioned, so nothing shifts.
 * @param props - The photo and whether its source is still loading.
 * @returns The placeholder layer.
 */
export function OpenPlaceholder({
  image,
  loading
}: Readonly<{ image: ImageRecord; loading: boolean }>): React.JSX.Element {
  const url = useThumbnail(image, "lg")
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-(--z-sticky) flex items-center justify-center bg-canvas p-2 transition-opacity duration-(--dur-slow) motion-reduce:transition-none",
        loading && url ? "opacity-100" : "opacity-0"
      )}
    >
      {url ? (
        <img
          src={url}
          alt=""
          className="max-h-full max-w-full object-contain"
          draggable={false}
          // The other end of the grid thumbnail's shared-element transition (named only while one runs forward).
          style={
            document.documentElement.dataset.vtDir === "forward" ? { viewTransitionName: "photo" } : undefined
          }
        />
      ) : null}
    </div>
  )
}
