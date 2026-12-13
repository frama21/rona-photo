import { useT } from "@/shared/i18n"
/**
 * "Skip to main content" link (UID §11.3, WCAG 2.4.1): visually hidden until
 * it receives keyboard focus, then shown as a floating pill above all chrome.
 */
export function SkipLink() {
  const t = useT()

  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-(--z-toast) focus:rounded-md focus:border focus:border-panel-border focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
    >
      {t("ui.skip-link.skip-to-main-content")}
    </a>
  )
}
