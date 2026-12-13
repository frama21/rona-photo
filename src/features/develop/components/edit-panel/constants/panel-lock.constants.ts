/**
 * The Develop panel's temporary lock (design system, PanelSection "Terkunci sementara"; ADR-0050): while a cold RAW
 * shows its camera preview, the panel is inert and dimmed like any disabled control, fading in and out.
 */
export const LOCK_CLASS = "transition-opacity duration-(--dur-base) ease-out"

/** Added while locked. */
export const LOCKED_CLASS = "cursor-not-allowed opacity-50"
