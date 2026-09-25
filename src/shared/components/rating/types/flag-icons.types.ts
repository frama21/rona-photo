import type { Flag } from "@/shared/entities/image-record/index"

export interface FlagIconProps {
  flag: Flag
  /** Icon box size class override; defaults to h-3 w-3. */
  className?: string
}
