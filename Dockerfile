# syntax=docker/dockerfile:1
# LUMEN image: `development` (Vite dev server and project tooling) and `runtime` (the production build on Caddy).
#   docker compose up app                                   production build on http://localhost:8080
#   docker compose --profile development up app-dev         dev server on http://localhost:5173
# The WASM toolchains (Emscripten) and SonarQube are separate Compose services (profile `development`).

ARG NODE_VERSION=24

# ---- dependencies ---------------------------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
# pnpm is pinned by package.json#packageManager; git lets vite stamp the commit when the checkout is mounted (dev).
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends git ca-certificates >/dev/null \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g --silent pnpm@12.6.0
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
# Shown in Copy diagnostics (the image has no .git): `docker compose build --build-arg APP_COMMIT=$(git rev-parse --short HEAD)`
ARG APP_COMMIT=unknown
ENV APP_COMMIT=${APP_COMMIT}
# `pnpm build` (tsc -b + vite/rollup + workbox) peaks at ~1.4 GB resident. Capping V8's heap makes it collect instead of
# growing until the kernel kills it on a small host; raise NODE_MAX_OLD_SPACE (MB) if a build ever reports
# "JavaScript heap out of memory". Give Docker at least 3 GB of memory for builds.
ARG NODE_MAX_OLD_SPACE=2048
RUN NODE_OPTIONS="--max-old-space-size=${NODE_MAX_OLD_SPACE}" pnpm build && node scripts/check-dist.mjs

# ---- runtime: static files on Caddy with the headers the app needs ---------------------------------------------------
# The Caddyfile lives here, not in a separate file. Same headers as firebase.json: cross-origin isolation (LibRaw needs
# SharedArrayBuffer), no site-wide Content-Security-Policy (it is a <meta> tag in index.html; a CSP header would reach
# the workers and break LibRaw's glue — README §Security), Trusted Types report-only on documents only.
FROM caddy:2.10-alpine AS runtime
COPY <<'CADDYFILE' /etc/caddy/Caddyfile
{
	admin off
	auto_https off
}

:8080 {
	root * /srv
	encode zstd gzip

	header {
		Cross-Origin-Opener-Policy same-origin
		Cross-Origin-Embedder-Policy require-corp
		Cross-Origin-Resource-Policy cross-origin
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy no-referrer
		Permissions-Policy "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()"
		-Server
	}

	# Hashed build assets never change.
	@assets path /assets/*
	header @assets Cache-Control "public, max-age=31536000, immutable"

	# Service worker and manifest are always revalidated (update flow, SRS-PWA-002).
	@revalidate path /sw.js /workbox-*.js /manifest.webmanifest
	header @revalidate Cache-Control no-cache
	@manifest path /manifest.webmanifest
	header @manifest Content-Type application/manifest+json

	# Documents (routes without a file extension, and .html): no-cache + the Trusted Types trial.
	@document path_regexp ^/[^.]*$|\.html$
	header @document {
		Cache-Control no-cache
		Content-Security-Policy-Report-Only "require-trusted-types-for 'script'"
	}

	# SPA: unknown routes serve index.html.
	try_files {path} /index.html
	file_server
}
CADDYFILE
COPY --from=build /app/dist /srv
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
