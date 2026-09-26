import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
// One self-hosted variable family (SRS-DSN-007; CSP font-src 'self'; Workbox precaches the woff2), weight axis only.
import "@fontsource-variable/inter/wght.css"
import "./styles/globals.css"
import { App } from "./App"
import { initApp } from "./services/init.service"
import { installTrustedTypesPolicy } from "./services/trusted-types-policy.service"

// First, before anything creates a worker or parses XMP (Security.md §6.3).
installTrustedTypesPolicy()

// The boot splash from index.html stays up until the interface language has loaded.
void initApp().then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
})
