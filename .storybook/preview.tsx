import * as React from "react"
import type { Preview } from "@storybook/react-vite"
import { registerCatalogues, setLocale, type Locale } from "../src/shared/i18n"
import { catalogues } from "../src/app/i18n"
import "../src/app/styles/globals.css"

// Complex shared components read their copy through t(): load the app's catalogues like the app does.
registerCatalogues(catalogues)

/** Theme and language are toolbar globals, so every story is reviewable in both themes and both locales. */
const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { title: "Theme", items: ["dark", "light"], dynamicTitle: true }
    },
    locale: {
      description: "Language",
      toolbar: { title: "Language", items: ["en", "id"], dynamicTitle: true }
    }
  },
  initialGlobals: { theme: "dark", locale: "en" },
  decorators: [
    (Story, ctx) => {
      const [ready, setReady] = React.useState<string | null>(null)
      const { theme, locale } = ctx.globals as { theme: "dark" | "light"; locale: Locale }
      document.documentElement.classList.toggle("dark", theme === "dark")
      React.useEffect(() => {
        void setLocale(locale).then(() => setReady(locale))
      }, [locale])
      return ready === locale ? (
        <div className="bg-background p-6 text-foreground">
          <Story />
        </div>
      ) : null
    }
  ]
}
export default preview
