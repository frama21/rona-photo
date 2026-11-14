import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { VariantProps } from "class-variance-authority"
import { buttonVariants } from "@/shared/components/ui/constants/button.constant"

export type ButtonVariant = "elevated" | "flat" | "tonal" | "outlined" | "text" | "plain"
export type ButtonColor = "neutral" | "accent" | "danger"
export type ButtonSize = "small" | "regular" | "large"

export interface ButtonProps
  extends
    Omit<React.ComponentPropsWithoutRef<typeof ButtonPrimitive>, "color">,
    Omit<VariantProps<typeof buttonVariants>, "iconOnly" | "variant" | "color" | "size" | "block"> {
  /** The shape. `flat` + `accent` is the screen's one main action. Default `outlined`. */
  variant?: ButtonVariant
  /** `accent` follows the app; `danger` is only for deleting, always with a verb and the trash icon. */
  color?: ButtonColor
  /** small 32 px (dense work panels), regular 40 px (dialogs, launcher, settings), large 48 px; 44 px minimum on touch. */
  size?: ButtonSize
  /** Icon only: a round button. `label` is then required (it becomes the `aria-label`). */
  icon?: React.ReactNode
  /** The action's name for an icon-only button. */
  label?: string
  /** An action icon before the text (download, folder, trash). */
  prependIcon?: React.ReactNode
  /** A direction or menu hint after the text (a chevron). */
  appendIcon?: React.ReactNode
  /** As wide as its container. */
  block?: boolean
  /**
   * A job started by this button is running: the content is hidden (the width stays), a spinner in the text colour
   * shows, `aria-busy` is set and clicks are ignored, with keyboard focus kept on the button.
   */
  loading?: boolean
}
