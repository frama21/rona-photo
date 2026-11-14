import { cva } from "class-variance-authority"

/** A fill mixed with 8% black on hover: the white text keeps its contrast (a `filter` would dim it). */
const DARKEN_FG = "hover:bg-[color-mix(in_srgb,var(--fg)_92%,black)]"
const DARKEN_ACCENT = "hover:bg-[color-mix(in_srgb,var(--accent-fill)_92%,black)]"
const DARKEN_DANGER = "hover:bg-[color-mix(in_srgb,var(--danger-fill)_92%,black)]"
/** The hover layer of the quiet variants: the text colour at 6%. */
const VEIL = "hover:bg-[color-mix(in_srgb,var(--fg)_6%,transparent)]"

/**
 * One button for every action (design guide Button): six shapes, three colours, three sizes. Shape and colour are
 * separate; `danger` only fills (it is for deleting), so its quiet shapes fall back to the neutral look.
 */
export const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md font-semibold transition-[color,background-color,border-color,scale] duration-(--dur-fast) ease-out active:scale-[.97] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        elevated: "shadow-e1",
        flat: "",
        tonal: "",
        outlined: "border border-border-strong bg-transparent text-fg",
        text: "bg-transparent text-fg", // i18n-ignore: the variant name, class names follow
        plain: "bg-transparent text-fg underline-offset-4 hover:underline"
      },
      color: { neutral: "", accent: "", danger: "" },
      size: {
        small: "h-8 gap-1.5 px-3 text-[13px] pointer-coarse:h-11 [&_svg]:size-4 pointer-coarse:[&_svg]:size-5",
        regular: "h-10 gap-2 px-4 text-sm pointer-coarse:h-11 [&_svg]:size-4 pointer-coarse:[&_svg]:size-5",
        large: "h-12 gap-2 px-6 text-base [&_svg]:size-5"
      },
      block: { true: "w-full", false: "" },
      /** An icon-only button is a circle as wide as it is tall. */
      iconOnly: { true: "rounded-full px-0", false: "" }
    },
    compoundVariants: [
      {
        variant: ["flat", "elevated"],
        color: "neutral",
        class: ["bg-[color-mix(in_srgb,var(--fg)_16%,var(--surface-1))] text-fg", DARKEN_FG]
      },
      {
        variant: ["flat", "elevated"],
        color: "accent",
        class: ["bg-accent-fill text-on-accent", DARKEN_ACCENT]
      },
      {
        variant: ["flat", "elevated"],
        color: "danger",
        class: ["bg-danger-fill text-on-danger-fill", DARKEN_DANGER]
      },
      {
        variant: "tonal",
        color: ["neutral", "danger"],
        class: ["bg-[color-mix(in_srgb,var(--fg)_8%,var(--surface-1))] text-fg", VEIL]
      },
      { variant: "tonal", color: "accent", class: ["bg-accent-soft text-accent-on-soft", VEIL] },
      { variant: "outlined", color: "accent", class: ["border-accent text-accent-on-soft", VEIL] },
      { variant: "outlined", color: ["neutral", "danger"], class: VEIL },
      { variant: "text", color: "accent", class: ["text-accent-on-soft", VEIL] },
      { variant: "text", color: ["neutral", "danger"], class: VEIL },
      { variant: "plain", color: "accent", class: "text-accent-on-soft" },
      { iconOnly: true, size: "small", class: "w-8 pointer-coarse:w-11" },
      { iconOnly: true, size: "regular", class: "w-10 pointer-coarse:w-11" },
      { iconOnly: true, size: "large", class: "w-12" }
    ],
    defaultVariants: { variant: "outlined", color: "neutral", size: "regular", block: false, iconOnly: false }
  }
)
