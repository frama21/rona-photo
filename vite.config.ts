import { defineConfig, transformWithOxc, type Connect, type Plugin } from "vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"
import { execSync } from "node:child_process"
import { readFile } from "node:fs/promises"
import { mcpDevRoute } from "./design-system/lib/mcp-dev-route.ts"
// Single source of truth (also imported by src/test/csp-snapshot.test.ts, SRS-NFR-010) — see that
// file's header comment for why this lives outside vite.config.ts's own composite TS project.
import {
  CONTENT_SECURITY_POLICY,
  documentHeaders,
  securityHeaders
} from "./src/app/config/security-headers.config.ts"

export { CONTENT_SECURITY_POLICY, securityHeaders }

const __dirname = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

// workbox-window is a vite-plugin-pwa dependency, not ours (a strict install layout does not hoist it), but the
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

/**
 * Serves a TypeScript file as a classic (non-module) script at `url`, in dev and in the build. For `theme-init`,
 * which must run before first paint: a module script is deferred, and the CSP forbids inline scripts. The file has
 * no imports, so compiling it alone is enough.
 * @param url - Where the script is served, e.g. "/theme-init.js".
 * @param source - The TypeScript file.
 * @returns The plugin.
 */
const classicScript = (url: string, source: string): Plugin => {
  /**
   * Compiles the source file to plain JavaScript.
   * @returns The compiled code.
   */
  const compile = async (): Promise<string> =>
    (await transformWithOxc(await readFile(source, "utf8"), source, { lang: "ts" })).code
  return {
    name: "rona-classic-script",
    configureServer(server) {
      server.middlewares.use(url, (_req, res, next) => {
        compile()
          .then(code => {
            res.setHeader("Content-Type", "text/javascript")
            res.end(code)
          })
          .catch(next)
      })
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: url.slice(1), source: await compile() })
    }
  }
}

/**
 * Ships the CSP with the built app, as a <meta> tag in index.html.
 *
 * Build-only, and that is not an oversight. `@vitejs/plugin-react` injects its
 * React Refresh preamble into the dev HTML as an *inline* script; a policy
 * without 'unsafe-inline' blocks it, the preamble never runs, and the dev app
 * is a blank page. A dev CSP could only exist by adding 'unsafe-inline' — i.e.
 * a different, weaker policy than production's, which is worse than none: it
 * would pass while the real policy fails. `bun run preview` is the CSP check.
 */
function cspMetaPlugin(): Plugin {
  return {
    name: "rona-csp-meta",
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
    name: "rona-preload-locale",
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
    name: "rona-preview-csp-header",
    configurePreviewServer(server) {
      const middleware: Connect.NextHandleFunction = (req, res, next) => {
        if (req.headers.accept?.includes("text/html")) {
          res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY)
          for (const [key, value] of Object.entries(documentHeaders)) res.setHeader(key, value)
        }
        next()
      }
      server.middlewares.use(middleware)
    },
    // Dev keeps its CSP-free documents (HMR), but gets the document-only Trusted Types trial header.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.headers.accept?.includes("text/html")) {
          for (const [key, value] of Object.entries(documentHeaders)) res.setHeader(key, value)
        }
        next()
      })
    }
  }
}

/**
 * Short commit hash for "Copy diagnostics" (SRS-FTR-040): `APP_COMMIT` when set (Docker builds have no .git), else git,
 * else "unknown" (e.g. a source-only build).
 * @returns The hash.
 */
function commitHash(): string {
  if (process.env.APP_COMMIT) return process.env.APP_COMMIT
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
  } catch {
    return "unknown"
  }
}

export default defineConfig(() => ({
  define: {
    __APP_COMMIT__: JSON.stringify(commitHash())
  },
  plugins: [
    // Dev: /mcp serves the same package as production, so Settings > MCP only ever points at <origin>/mcp.
    mcpDevRoute(__dirname, "scripts/build-mcp.ts"),
    cspMetaPlugin(),
    classicScript("/theme-init.js", "src/app/theme-init.ts"),
    preloadLocalePlugin(),
    previewCspHeaderPlugin(),
    react(),
    // React Compiler (ADR-0014): auto-memoises components; RONA_REACT_COMPILER=0 builds without it for comparison.
    ...(process.env.RONA_REACT_COMPILER === "0" ? [] : [babel({ presets: [reactCompilerPreset()] })]),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      workbox: {
        // The streaming JPEG encoder's wasm (≈300 KB) is precached so export works offline on first use (ADR-0026).
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}", "assets/rona-jpeg-*.wasm"],
        // The UI is Latin; don't bloat the offline precache with Cyrillic/Greek/
        // Vietnamese font subsets. They stay as regular assets the browser
        // fetches on demand (via unicode-range) if a filename/keyword needs them.
        // Store screenshots are only for install UIs, never needed offline.
        globIgnores: ["**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2", "screenshots/**"],
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024,
        // Offline navigation: every route is the SPA shell (hash routes never reach the server anyway).
        navigateFallback: "index.html",
        // Static pages outside the app (security policy, RFC 9116 security.txt) are served as they are.
        navigateFallbackDenylist: [/^\/security(\/|$)/, /^\/\.well-known\//],
        // Drop precaches left by older builds once the new worker activates.
        cleanupOutdatedCaches: true,
        // ONNX Runtime and LibRaw wasm cached on first use → offline capable (FR-SYS-001). The AI models are
        // neither precached nor cached here: core/ai keeps the one verified copy of each (ADR-0058).
        // ignoreVary: the files are content-hashed, and a host that sends `Vary: Origin` would otherwise make the loader
        // a miss offline (it is asked for with and without an Origin header).
        runtimeCaching: [
          {
            // ONNX Runtime's loader; its .wasm falls under the rule below.
            urlPattern: /\/assets\/ort-[\w.-]+\.mjs$/,
            handler: "CacheFirst",
            options: {
              cacheName: "rona-ai-assets",
              expiration: { maxEntries: 20, purgeOnQuotaError: true },
              matchOptions: { ignoreVary: true }
            }
          },
          {
            urlPattern: /\.wasm$/,
            handler: "CacheFirst",
            options: {
              cacheName: "rona-wasm",
              expiration: { maxEntries: 10, purgeOnQuotaError: true },
              matchOptions: { ignoreVary: true }
            }
          }
        ]
      },
      manifest: {
        id: "/",
        name: "RONA Photo Editor",
        short_name: "RONA",
        description:
          "Professional photo editor that runs entirely in your browser — RAW development, masks and AI tools, " +
          "offline. Your photos never leave your device.",
        lang: "en",
        dir: "ltr",
        start_url: "/",
        scope: "/",
        theme_color: "#232323",
        background_color: "#1c1c1c",
        display: "standalone",
        // Desktop install: the top bar becomes the title bar (window-controls-overlay; see titlebar-* in globals.css).
        display_override: ["window-controls-overlay", "standalone", "minimal-ui"],
        orientation: "any",
        categories: ["photo", "graphics", "productivity"],
        prefer_related_applications: false,
        // One editor window: launching RONA again focuses the open one instead of racing it for the same project files.
        launch_handler: { client_mode: "focus-existing" },
        screenshots: [
          {
            src: "/screenshots/develop-wide.webp",
            sizes: "1280x800",
            type: "image/webp",
            form_factor: "wide",
            label: "Develop: edit a photo with Light, Color and Effects panels"
          },
          {
            src: "/screenshots/develop-narrow.webp",
            sizes: "780x1688",
            type: "image/webp",
            form_factor: "narrow",
            label: "Develop on a phone"
          },
          {
            src: "/screenshots/presets-narrow.webp",
            sizes: "780x1688",
            type: "image/webp",
            form_factor: "narrow",
            label: "Presets gallery on a phone"
          }
        ],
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
      { find: /^@\//, replacement: `${resolve(__dirname, "./src")}/` }
    ]
  },
  // Listen on all interfaces: localhost plus the LAN address (test on a phone on the same Wi-Fi).
  server: {
    host: true,
    headers: securityHeaders
  },
  preview: {
    host: true,
    headers: securityHeaders
  },
  build: {
    target: "es2022",
    modulePreload: true,
    // Real per-chunk budgets live in scripts/size-budget.json (bun run check:size). The only chunk over Vite's generic
    // 500 kB warning is libheif-bundle (~2 MB, its WASM inlined), lazy-loaded only when a HEIC is imported (ADR-0019).
    chunkSizeWarningLimit: 2100,
    rollupOptions: {
      // The React Compiler runs through Babel on purpose (ADR-0014); its timing note is expected, not actionable.
      checks: { pluginTimings: false },
      output: {
        // A module page chunk carries its module name (`develop-…`, not `page-…`): the size budgets match by name.
        chunkFileNames(chunk) {
          const page = /[\\/]src[\\/]features[\\/]([^\\/]+)[\\/]pages[\\/][A-Za-z0-9]+Page\.tsx$/.exec(
            chunk.facadeModuleId ?? ""
          )
          return `assets/${page ? page[1] : "[name]"}-[hash].js`
        },
        // Everything the entry imports statically goes into one `startup` chunk: split finely, Welcome needed ~55
        // requests before first paint, ten round trips on a slow link (SRS-NFR-002). The vendor chunks keep their names,
        // the size budgets match them.
        codeSplitting: {
          groups: [
            // Anchored to node_modules/: `@base-ui/react/` must not land in the React chunk.
            { name: "react-vendor", test: /[\\/]node_modules[\\/](react-dom|react|scheduler)[\\/]/, priority: 2 },
            { name: "ui-vendor", test: /[\\/]lucide-react[\\/]/, priority: 1 },
            { name: "state", test: /[\\/](zustand|immer)[\\/]/, priority: 1 },
            { name: "exif-reader", test: /[\\/]node_modules[\\/]exifreader[\\/]/, priority: 1 },
            { name: "startup", tags: ["$initial"] }
          ]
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
    // Crawl only the app's entry; by default Vite crawls every *.html in the repo, including the design-system guide's
    // previews (ADR-0037).
    entries: ["index.html"],
    include: ["react", "react-dom", "zustand"],
    // WASM-backed packages must not be pre-bundled (TDD §10.1)
    exclude: ["onnxruntime-web"]
  }
}))
