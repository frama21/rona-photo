import { cva } from "class-variance-authority"

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-[color,background-color,border-color,scale] duration-(--dur-base) ease-out active:scale-[.97] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 pointer-coarse:[&_svg]:size-5",
  {
    variants: {
      variant: {
        default: "bg-accent-fill text-on-accent hover:bg-[color-mix(in_srgb,var(--accent-fill)_92%,black)]",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-surface-hover hover:text-foreground",
        outline: "border border-border-strong bg-transparent hover:bg-surface-hover hover:text-foreground",
        destructive:
          "bg-danger-fill text-on-danger-fill hover:bg-[color-mix(in_srgb,var(--danger-fill)_92%,black)]",
        link: "text-accent-strong underline-offset-4 hover:underline"
      },
      size: {
        default: "h-8 px-3 pointer-coarse:h-11 pointer-coarse:px-4",
        sm: "h-7 px-2 text-xs pointer-coarse:h-10 pointer-coarse:px-3 pointer-coarse:text-sm",
        lg: "h-10 px-6 pointer-coarse:h-12",
        icon: "h-8 w-8 p-0 pointer-coarse:size-11"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
)
