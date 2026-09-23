import { defineConfig, type Connect, type Plugin } from "vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"
import { execSync } from "node:child_process"

const __dirname = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

// pnpm does not hoist workbox-window (a vite-plugin-pwa dependency), but the
// virtual:pwa-register module imports it from app code. Resolve the package
// through vite-plugin-pwa's own dependency tree and alias its ESM entry.
const workboxWindow = resolve(
  dirname(
    require.resolve("workbox-window/package.json", {
      paths: [dirname(require.resolve("vite-plugin-pwa/package.json"))]
    })
  ),
  "index.mjs"
)

// onnxruntime-web's exports map hides ./dist/*, but the app imports the wasm
// backend assets with ?url for same-origin serving — alias to the real files.
const ortDist = dirname(require.resolve("onnxruntime-web"))

// COOP/COEP headers are required for WASM + SharedArrayBuffer (TDD §10.3)
const crossOriginIsolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "cross-origin"
}

/**
 * TDD §13.2. Injected into the built index.html and sent as a header by
 * `vite preview` — a static bundle has no server of its own, so the meta tag is
 * what actually travels to production.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
  // Note: `frame-ancestors` is intentionally omitted — it is ignored (with a
  // console warning) when the CSP is delivered via <meta>, which is our primary
  // mechanism. Clickjacking is covered by the X-Frame-Options header below.
].join("; ")

/**
 * Ships the CSP with the built app, as a <meta> tag in index.html.
 *
 * Build-only, and that is not an oversight. `@vitejs/plugin-react` injects its
 * React Refresh preamble into the dev HTML as an *inline* script; a policy
 * without 'unsafe-inline' blocks it, the preamble never runs, and the dev app
 * is a blank page. A dev CSP could only exist by adding 'unsafe-inline' — i.e.
 * a different, weaker policy than production's, which is worse than none: it
 * would pass while the real policy fails. `pnpm preview` is the CSP check.
 */
function cspMetaPlugin(): Plugin {
  return {
    name: "lumen-csp-meta",
    apply: "build",
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
          injectTo: "head-prepend"
        }
      ]
    }
  }
}

/**
 * The English catalogue is awaited before the first render (`initApp()`), yet only `index.js` knows to `import()` it, so
 * the browser found it a full round trip after the entry script ran. Preloading it from the HTML starts the fetch in
 * parallel with the entry (SRS-NFR-002, Welcome LCP on the low-end profile). English is the default; Indonesian users
 * still fetch theirs after the entry, as before.
 */
function preloadLocalePlugin(): Plugin {
  return {
    name: "lumen-preload-locale",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        const file = Object.keys(ctx.bundle ?? {}).find(f => /^assets\/en-[\w-]+\.js$/.test(f))
        if (!file) return []
        return [
          { tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `/${file}` }, injectTo: "head" }
        ]
      }
    }
  }
}

/**
 * Sends the CSP with navigation requests only — NOT with every response.
 *
 * This is load-bearing, not tidiness. A dedicated worker fetched over http(s)
 * takes its CSP from *its own* response headers, not from the page's. Vite's
 * `preview.headers` would apply to every response, so /workers/*.js would be
 * served with `script-src 'self' 'wasm-unsafe-eval'` — and libraw's Emscripten
 * glue calls `new Function`, which that forbids. RAW decoding then dies
 * silently, since the decoder reports any failure as "unsupported format".
 * Navigations ask for text/html; worker and asset fetches do not.
 *
 * The same trap applies to production: whatever host serves this must scope the
 * CSP to documents. The <meta> tag does that by construction, which is why it
 * is the primary delivery mechanism (see README ▸ Deployment).
 */
function previewCspHeaderPlugin(): Plugin {
  return {
    name: "lumen-preview-csp-header",
    configurePreviewServer(server) {
      const middleware: Connect.NextHandleFunction = (req, res, next) => {
        if (req.headers.accept?.includes("text/html")) {
          res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY)
        }
        next()
      }
      server.middlewares.use(middleware)
    }
  }
}

// Dev/preview security headers. These MIRROR the production "**" headers block in
// firebase.json — keep the two in sync. (They can't share a source: this object
// feeds the Vite dev/preview server, firebase.json feeds the production host.)
const securityHeaders = {
  ...crossOriginIsolationHeaders,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // Header-delivered clickjacking protection (the CSP <meta> cannot carry
  // frame-ancestors); a production host should send this too.
  "X-Frame-Options": "DENY",
  // Deny powerful features this editor never uses, so a compromised dependency
  // can't reach them (defense-in-depth; browsing-topics=() opts out of Topics).
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()"
}

/** Short commit hash for "Copy diagnostics" (SRS-FTR-040); "unknown" outside a git checkout (e.g. a source-only build). */
function commitHash(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
  } catch {
    return "unknown"
  }
}

export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(commitHash())
  },
  plugins: [
    cspMetaPlugin(),
    preloadLocalePlugin(),
    previewCspHeaderPlugin(),
    react(),
    // React Compiler (ADR-0014): auto-memoises components; LUMEN_REACT_COMPILER=0 builds without it for comparison.
    ...(process.env.LUMEN_REACT_COMPILER === "0" ? [] : [babel({ presets: [reactCompilerPreset()] })]),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // The UI is Latin; don't bloat the offline precache with Cyrillic/Greek/
        // Vietnamese font subsets. They stay as regular assets the browser
        // fetches on demand (via unicode-range) if a filename/keyword needs them.
        globIgnores: ["**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2"],
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024,
        // AI models & ONNX/LibRaw wasm cached on first use → offline capable (FR-SYS-001)
        runtimeCaching: [
          {
            // Allow an optional ?v= cache-busting query (models are versioned in
            // ai-session.ts so an in-place model update reaches cached users).
            urlPattern: /\/(models|ort)\/.*\.(onnx|wasm|mjs)(\?.*)?$/,
            handler: "CacheFirst",
            options: {
              cacheName: "lumen-ai-assets",
              expiration: { maxEntries: 20 }
            }
          },
          {
            urlPattern: /\.wasm$/,
            handler: "CacheFirst",
            options: { cacheName: "lumen-wasm" }
          }
        ]
      },
      manifest: {
        name: "LUMEN Photo Editor",
        short_name: "LUMEN",
        description: "Professional client-side photo editor",
        theme_color: "#1c1c1c",
        background_color: "#1c1c1c",
        display: "standalone",
        orientation: "any",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      }
    })
  ],
  resolve: {
    alias: [
      { find: "workbox-window", replacement: workboxWindow },
      // Regex keeps the ?url query intact on the rewritten id
      { find: /^onnxruntime-web\/dist\//, replacement: `${ortDist}/` },
      { find: "@app", replacement: resolve(__dirname, "./src/app") },
      { find: "@features", replacement: resolve(__dirname, "./src/features") },
      { find: "@shared", replacement: resolve(__dirname, "./src/shared") },
      { find: "@engine", replacement: resolve(__dirname, "./src/engine") },
      { find: /^@\//, replacement: `${resolve(__dirname, "./src")}/` }
    ]
  },
  server: {
    headers: securityHeaders
  },
  preview: {
    headers: securityHeaders
  },
  build: {
    target: "es2022",
    modulePreload: true,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined
          // Anchored to node_modules/: `@base-ui/react/` must not land in the React chunk. Base UI itself is left to
          // automatic splitting so dialogs, menus and selects only ship with the screens that use them.
          if (/[\\/]node_modules[\\/](react-dom|react|scheduler)[\\/]/.test(id)) return "react-vendor"
          if (/[\\/](lucide-react)[\\/]/.test(id)) {
            return "ui-vendor"
          }
          if (/[\\/](zustand|immer)[\\/]/.test(id)) return "state"
          return undefined
        }
      }
    },
    assetsInlineLimit: 4096
  },
  worker: {
    format: "es",
    rollupOptions: {
      output: {
        entryFileNames: "workers/[name]-[hash].js"
      }
    }
  },
  optimizeDeps: {
    include: ["react", "react-dom", "zustand"],
    // WASM-backed packages must not be pre-bundled (TDD §10.1)
    exclude: ["libraw-wasm", "onnxruntime-web"]
  }
})
