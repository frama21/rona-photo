import { cva } from "class-variance-authority"

/** The 16 px box of a checkbox: neutral (foreground fill) by default, accent for the screen's main choice, danger for a choice that deletes. */
export const checkboxBoxVariants = cva(
  "flex size-4 items-center justify-center rounded-xs border border-border-strong transition-[color,background-color,border-color,scale] duration-(--dur-fast) ease-out group-active:scale-95",
  {
    variants: {
      tone: {
        neutral:
          "group-data-checked:border-fg group-data-checked:bg-fg group-data-checked:text-background group-data-indeterminate:border-fg group-data-indeterminate:bg-fg group-data-indeterminate:text-background",
        accent:
          "group-data-checked:border-accent-fill group-data-checked:bg-accent-fill group-data-checked:text-on-accent group-data-indeterminate:border-accent-fill group-data-indeterminate:bg-accent-fill group-data-indeterminate:text-on-accent",
        danger:
          "group-data-checked:border-danger-fill group-data-checked:bg-danger-fill group-data-checked:text-on-danger-fill group-data-indeterminate:border-danger-fill group-data-indeterminate:bg-danger-fill group-data-indeterminate:text-on-danger-fill"
      }
    },
    defaultVariants: { tone: "neutral" }
  }
)
