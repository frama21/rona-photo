import type { ImageRecord } from "@/shared/entities/image-record"
import type { SmartCollection, SmartRule } from "../types/project-db.types"

/**
 * The value of a rule's field on a photo.
 * @param image - The photo.
 * @param field - The rule field.
 * @returns The value to compare.
 */
function fieldValue(image: ImageRecord, field: SmartRule["field"]): string | number | boolean {
  switch (field) {
    case "rating":
      return image.rating
    case "colorLabel":
      return image.colorLabel
    case "flag":
      return image.flag
    case "iso":
      return image.exif.iso ?? 0
    case "aperture":
      return image.exif.aperture ?? 0
    case "focalLength":
      return image.exif.focalLength ?? 0
    case "camera":
      return image.exif.camera ?? ""
    case "lens":
      return image.exif.lens ?? ""
    case "keyword":
      return image.keywords.join("|")
    case "fileName":
      return image.fileName
    case "isRaw":
      return image.isRaw
    case "processed":
      return image.processed
  }
}

/**
 * Whether a photo satisfies one smart-collection rule.
 * @param image - The photo.
 * @param rule - The rule.
 * @returns True on a match.
 */
export function matchesRule(image: ImageRecord, rule: SmartRule): boolean {
  const actual = fieldValue(image, rule.field)
  const expected = rule.value

  switch (rule.op) {
    case "eq":
      return String(actual).toLowerCase() === String(expected).toLowerCase()
    case "neq":
      return String(actual).toLowerCase() !== String(expected).toLowerCase()
    case "gt":
      return Number(actual) > Number(expected)
    case "gte":
      return Number(actual) >= Number(expected)
    case "lt":
      return Number(actual) < Number(expected)
    case "lte":
      return Number(actual) <= Number(expected)
    case "contains":
      return String(actual).toLowerCase().includes(String(expected).toLowerCase())
  }
}

/**
 * The photos in a smart collection (all or any rule must match).
 * @param images - All photos.
 * @param collection - The smart collection.
 * @returns The matching photos; none for a collection without rules.
 */
export function evaluateSmartCollection(images: ImageRecord[], collection: SmartCollection): ImageRecord[] {
  if (collection.rules.length === 0) return []
  return images.filter(image =>
    collection.match === "all"
      ? collection.rules.every(rule => matchesRule(image, rule))
      : collection.rules.some(rule => matchesRule(image, rule))
  )
}

/**
 * Default smart collections seeded into new projects (PRD FR-CAT-003 examples).
 * @param makeId - Creates collection ids.
 * @returns The default smart collections.
 */
export function defaultSmartCollections(makeId: () => string): SmartCollection[] {
  return [
    {
      id: makeId(),
      name: "Picks",
      match: "all",
      rules: [{ field: "flag", op: "eq", value: "pick" }]
    },
    {
      id: makeId(),
      name: "4+ Stars",
      match: "all",
      rules: [{ field: "rating", op: "gte", value: 4 }]
    },
    {
      id: makeId(),
      name: "High ISO (3200+)",
      match: "all",
      rules: [{ field: "iso", op: "gte", value: 3200 }]
    },
    {
      id: makeId(),
      name: "Edited",
      match: "all",
      rules: [{ field: "processed", op: "eq", value: true }]
    }
  ]
}
