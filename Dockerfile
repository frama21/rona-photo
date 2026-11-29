# syntax=docker/dockerfile:1
# RONA image: `development` (Vite dev server and project tooling) and `runtime` (the production build on nginx).
#   docker compose up app                                   production build on http://localhost:8080
#   docker compose --profile development up app-dev         dev server on http://localhost:5173
# The WASM toolchains (Emscripten) and SonarQube are separate Compose services (profile `development`).

ARG NODE_VERSION=24

# The repository's .git, for the commit shown in Copy diagnostics. docker-compose.yml passes the real one as an extra
# build context (`additional_contexts: git: ./.git`); a plain `docker build` gets this empty stage and says "unknown".
FROM scratch AS git

# ---- dependencies ---------------------------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
# pnpm is pinned by package.json#packageManager; git lets vite stamp the commit when the checkout is mounted (dev).
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends git ca-certificates >/dev/null \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g --silent pnpm@12.6.0 \
  && git config --global --add safe.directory /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# LEFTHOOK=0: there is no git checkout here, so the only allowed install script (the git hook) has nothing to do.
RUN LEFTHOOK=0 pnpm install --frozen-lockfile

# ---- development: dev server + tooling (lint, typecheck, unit tests, guards) ------------------------------------------
FROM deps AS development
ENV CHOKIDAR_USEPOLLING=1
EXPOSE 5173
CMD ["pnpm", "dev", "--host", "0.0.0.0"]

# ---- build ----------------------------------------------------------------------------------------------------------
FROM deps AS build
COPY . .
# Commit for Copy diagnostics: vite reads it from the .git mounted below (read-only, only for this step, never copied into
# a layer). APP_COMMIT overrides it when set, e.g. in CI without a checkout.
ARG APP_COMMIT=
ENV APP_COMMIT=${APP_COMMIT}
# `pnpm build` (tsc -b + vite/rollup + workbox) peaks at ~1.4 GB resident. Capping V8's heap makes it collect instead of
# growing until the kernel kills it on a small host; raise NODE_MAX_OLD_SPACE (MB) if a build ever reports
# "JavaScript heap out of memory". Give Docker at least 3 GB of memory for builds.
ARG NODE_MAX_OLD_SPACE=2048
RUN --mount=type=bind,from=git,target=/app/.git \
  NODE_OPTIONS="--max-old-space-size=${NODE_MAX_OLD_SPACE}" pnpm build && node scripts/check-dist.ts

# ---- runtime: static files on nginx with the headers the app needs --------------------------------------------------
# The nginx config lives here (a heredoc), not in a separate file. Same headers as firebase.json: cross-origin isolation
# (LibRaw needs SharedArrayBuffer), no site-wide Content-Security-Policy (it is a <meta> tag in index.html; a CSP header
# would reach the workers and break LibRaw's glue — README §Security), Trusted Types report-only on documents only.
# `add_header` in a location replaces the server's set, so each location repeats the shared headers.
FROM nginx:1.27-alpine AS runtime
COPY <<'NGINX' /etc/nginx/conf.d/default.conf
server {
  listen 8080;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;
  server_tokens off;
  # Behind a proxy the container's own port must never leak into a redirect's Location.
  absolute_redirect off;
  gzip on;
  gzip_types text/css application/javascript application/json application/wasm application/manifest+json image/svg+xml;

  # Hashed build assets never change.
  location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # nginx's mime.types has no .webmanifest; revalidated like the service worker.
  location = /manifest.webmanifest {
    types { }
    default_type application/manifest+json;
    add_header Cache-Control "no-cache" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # Service worker is always revalidated (update flow, SRS-PWA-002).
  location ~ ^/(sw\.js|workbox-[^/]+\.js)$ {
    add_header Cache-Control "no-cache" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # The packed MCP server (`npx -y <origin>/mcp`, Settings > MCP): a tarball with no extension, always revalidated.
  location = /mcp {
    default_type application/gzip;
    add_header Cache-Control "no-cache" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    try_files $uri =404;
  }

  # Everything else, SPA fallback to index.html (documents get the Trusted Types report-only trial).
  location / {
    add_header Cache-Control "no-cache" always;
    add_header Content-Security-Policy-Report-Only "require-trusted-types-for 'script'" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()" always;
    # A static page folder (e.g. /security) is served from its index.html without a redirect; the rest is the SPA.
    try_files $uri $uri/index.html /index.html;
  }
}
NGINX
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
