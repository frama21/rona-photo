import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
// Self-hosted variable fonts (CSP font-src 'self'; Workbox precaches the woff2).
// Weight axis only — no italic/optical subsets — to keep the offline cache lean.
import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/space-grotesk/wght.css"
import "@fontsource-variable/jetbrains-mono/wght.css"
import "./styles/globals.css"
import { App } from "./App"
import { initApp } from "./init"

initApp()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
