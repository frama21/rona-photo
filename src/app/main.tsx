import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
// One self-hosted variable family (SRS-DSN-007; CSP font-src 'self'; Workbox precaches the woff2), weight axis only.
import "@fontsource-variable/inter/wght.css"
import "./styles/globals.css"
import { App } from "./App"
import { initApp } from "./init"

initApp()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
