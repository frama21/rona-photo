import { useState } from "react"
import { useAppStore } from "@/app/stores"
import type { EditableMetadata, ImageRecord } from "@/shared/entities/image-record"
import { Input, Label } from "@/shared/components/ui"
import { parseCoordinates } from "@/shared/helpers/format.helper"
import { cn } from "@/shared/helpers/cn.helper"
import { useT, type MessageKey } from "@/shared/i18n"

/** The location actually in force: a manual override, else the camera's own. */
type TextMetadataField = "title" | "caption" | "copyright"

/**
 * The location shown for a photo: the user's override, else the camera's GPS.
 * @param image - The photo.
 * @returns The coordinates, or undefined.
 */
export function effectiveLocation(image: ImageRecord): { lat: number; lng: number } | undefined {
  return image.metadata.location ?? image.exif.gps
}

export function InfoSection({ image }: { image: ImageRecord }) {
  const t = useT()

  const [locationError, setLocationError] = useState(false)

  /**
   * Saves metadata changes to the photo.
   * @param updates - The changed fields.
   */
  const patch = (updates: Partial<EditableMetadata>) => {
    const catalog = useAppStore.getState().catalog
    const current = catalog.images.find(img => img.id === image.id)
    if (!current) return
    catalog.updateImage(image.id, { metadata: { ...current.metadata, ...updates } })
  }

  /**
   * Saves a text field if it changed.
   * @param field - The field.
   * @param value - The new text.
   */
  const commitText = (field: TextMetadataField, value: string) => {
    const current = useAppStore.getState().catalog.images.find(img => img.id === image.id)
    if (!current || (current.metadata[field] ?? "") === value) return
    patch({ [field]: value })
  }

  /**
   * Saves a typed location, clears it when empty, or flags invalid text.
   * @param value - The typed text.
   */
  const commitLocation = (value: string) => {
    if (value.trim() === "") {
      setLocationError(false)
      // Clearing drops the override so the camera's EXIF reading resurfaces.
      if (image.metadata.location) patch({ location: undefined })
      return
    }
    const parsed = parseCoordinates(value)
    if (!parsed) {
      setLocationError(true)
      return
    }
    setLocationError(false)
    patch({ location: parsed })
  }

  const fields: { field: TextMetadataField; labelKey: MessageKey }[] = [
    { field: "title", labelKey: "common.title" as const },
    { field: "caption", labelKey: "common.caption" as const },
    { field: "copyright", labelKey: "common.copyright" as const }
  ]

  const location = effectiveLocation(image)
  const fromCamera = !image.metadata.location && image.exif.gps !== undefined

  return (
    <div className="flex flex-col gap-2">
      {fields.map(({ field, labelKey }) => (
        <div key={field} className="flex flex-col gap-1">
          <Label htmlFor={`meta-${field}`} className="text-xs text-muted-foreground">
            {t(labelKey)}
          </Label>
          <Input
            id={`meta-${field}`}
            className="h-7 text-xs"
            defaultValue={image.metadata[field] ?? ""}
            onBlur={e => commitText(field, e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur()
            }}
          />
        </div>
      ))}

      <div className="flex flex-col gap-1">
        <Label htmlFor="meta-location" className="text-xs text-muted-foreground">
          {t("metadata.info-section.location")}
        </Label>
        <Input
          id="meta-location"
          className="h-7 font-mono text-xs"
          placeholder="-8.409518, 115.188919"
          aria-invalid={locationError}
          aria-describedby="meta-location-hint"
          defaultValue={location ? `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}` : ""}
          onBlur={e => commitLocation(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          }}
        />
        <p
          id="meta-location-hint"
          className={cn("text-xs", locationError ? "text-status-error" : "text-muted-foreground")}
        >
          {locationError
            ? t("metadata.info-section.location-error")
            : fromCamera
              ? t("metadata.info-section.from-camera")
              : image.metadata.location
                ? t("metadata.info-section.manual")
                : t("metadata.info-section.format-hint")}
        </p>
      </div>
    </div>
  )
}
