/**
 * Base UI modal dialog. It replaced the Radix one together with Select (WP-2.2): a Base UI popup portaled out of a
 * Radix modal dialog is inert, so the two libraries cannot share an overlay stack.
 */
/** Where the dialog sits: "auto" is a bottom sheet on the phone layout and centred on desktop (design guide Dialog); "center" stays centred everywhere (Settings, DD-06). */
export type DialogLayout = "auto" | "center"
