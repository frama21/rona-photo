/** One thumbnail of the Filmstrip. */
import type { ImageRecord } from "@/core/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { SyncStatusBadge } from "@/shared/components/sync-status"
import { CatalogChips, EnhancedBadge, describePhoto } from "@/shared/components/rating"
import { Skeleton } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"

export function FilmstripCell({
  image,
  active,
  selected,
  tabbable,
  onClick,
  onDoubleClick
}: Readonly<{
  image: ImageRecord
  active: boolean
  /** In the selection (for Sync) without being the one viewed: a 2 px `border-strong` line. */
  selected: boolean
  /** The one cell in the tab order (roving tabindex): the active photo. */
  tabbable: boolean
  onClick: (e: React.MouseEvent) => void
  onDoubleClick: () => void
}>) {
  const t = useT()
  const url = useThumbnail(image, "sm")
  return (
    <button // NOSONAR: virtualised thumbnail strip; a native <option> cannot render images
      type="button"
      role="option"
      data-image-id={image.id}
      tabIndex={tabbable ? 0 : -1}
      aria-selected={active}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      aria-label={describePhoto(image, t)}
      className={cn(
        "relative h-full w-full overflow-hidden rounded-lg border border-border bg-canvas",
        "focus-inset focus-visible:outline-none",
        // The one being viewed: a 2 px accent-strong line inside the item (design guide, Filmstrip).
        active && "border-transparent"
      )}
    >
      {url ? (
        <img src={url} alt="" draggable={false} className="h-full w-full select-none object-cover" />
      ) : (
        <Skeleton className="h-full w-full" />
      )}
      {/* The ring is drawn over the picture: an inset shadow on the button would sit under the image. */}
      {(active || selected) && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 rounded-lg ring-2 ring-inset",
            active ? "ring-accent-strong" : "ring-border-strong"
          )}
        />
      )}
      <SyncStatusBadge imageId={image.id} compact />
      {image.enhanced && (
        <span className="absolute right-1 top-1 flex items-center rounded bg-black/50 p-0.5">
          <EnhancedBadge enhanced={image.enhanced} />
        </span>
      )}
      <CatalogChips rating={image.rating} colorLabel={image.colorLabel} flag={image.flag} />
    </button>
  )
}
