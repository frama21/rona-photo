import { cva } from "class-variance-authority"

export const toggleVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out active:scale-[.97] hover:bg-surface-hover hover:text-foreground focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-pressed:bg-surface-hover data-pressed:text-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-border-strong bg-transparent hover:bg-surface-hover"
      },
      size: {
        default: "h-8 min-w-8 px-2.5 pointer-coarse:h-11 pointer-coarse:min-w-11",
        sm: "h-7 min-w-7 px-2 text-xs pointer-coarse:h-10 pointer-coarse:min-w-10 pointer-coarse:text-sm"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
)
