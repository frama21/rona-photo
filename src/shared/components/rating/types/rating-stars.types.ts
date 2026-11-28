import type { Rating } from "@/shared/entities/image-record/index"

export interface RatingStarsProps {
  rating: Rating
  onChange?: (r: Rating) => void
  size?: "sm" | "md"
  readOnly?: boolean
  /** Catalog stars of the design system: filled in the text colour instead of the rating colour. */
  plain?: boolean
}
