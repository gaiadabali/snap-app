# Snap Apps web image — Next.js as a Node server (`next start`), NOT a static
# export: server components, middleware, and httpOnly-cookie auth all need a
# running server (see next.config.ts, apps/web/src/lib/config.ts).
#
# Build context MUST be the repo root (this is a pnpm workspace):
#   docker build -f apps/web/Dockerfile -t snap-web:TAG .
#
# No secrets are needed at build time: apps/web/src/lib/config.ts reads
# GOOGLE_CLIENT_ID/SECRET and SNAP_API_URL lazily via process.env at request
# time, not at build time — so the same image is deployed unchanged across
# environments and configured only via the container's environment.
#
# The one exception is NEXT_PUBLIC_FREE_TAX_RETURNS_URL (see the build stage):
# Next inlines NEXT_PUBLIC_* into the client bundle at `next build`, so it is a
# build ARG, not a runtime variable. It is a public URL, not a secret.

# Node 22, not 20 — see apps/server/Dockerfile: pnpm@11.3.0 requires >=22.13,
# which the root package.json's engines field does not reflect.
FROM node:22.14.0-bookworm-slim AS base
# See apps/server/Dockerfile for why this installs pnpm via npm rather than
# `corepack prepare` (a signing-key mismatch in the node image's bundled
# corepack).
RUN npm install -g pnpm@11.3.0
WORKDIR /repo

# ── deps: full graph for @snap/web, including devDependencies (`next build`
# needs typescript/tailwind) ─────────────────────────────────────────────────
FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY packages/api-contract/package.json packages/api-contract/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/docai/package.json packages/docai/package.json
COPY packages/tax-engine/package.json packages/tax-engine/package.json
COPY packages/mail-engine/package.json packages/mail-engine/package.json
RUN pnpm install --frozen-lockfile --filter "@snap/web..."

# ── build ────────────────────────────────────────────────────────────────────
FROM deps AS build
COPY packages/api-contract packages/api-contract
# apps/web declares @snap/mail-engine (Spambank mail UI, spambank/BUILD.md T13);
# test/dockerfile-deps.test.ts fails without this line.
COPY packages/mail-engine packages/mail-engine
COPY apps/web apps/web
# `outputFileTracingRoot` in next.config.ts points at the repo root, so the
# workspace layout has to match what it will be at runtime.
WORKDIR /repo/apps/web
# `COPY --from=build .../public` must never fail on an absent source. It does
# exist now (the marketing app screenshots live in public/screens), but this
# stays so a checkout without it still builds.
RUN mkdir -p public

# Where the free-tax-returns house ad sends people (apps/web/src/lib/house-ads.ts).
# Inlined into the client bundle by `next build` and unchangeable afterwards.
# Empty (the default for a plain `docker build`) means the ad is not eligible
# and renders nothing. CI passes the real value; see publish-images.yml.
ARG NEXT_PUBLIC_FREE_TAX_RETURNS_URL=""
ENV NEXT_PUBLIC_FREE_TAX_RETURNS_URL=${NEXT_PUBLIC_FREE_TAX_RETURNS_URL}

# The store listings the App Store / Google Play buttons use (apps/web/src/lib/store-links.ts).
# Empty means "no listing yet": the buttons fall back to /download. Only the stores'
# own hosts are accepted. Never guessed.
ARG NEXT_PUBLIC_IOS_APP_STORE_URL=""
ARG NEXT_PUBLIC_GOOGLE_PLAY_URL=""
ENV NEXT_PUBLIC_IOS_APP_STORE_URL=${NEXT_PUBLIC_IOS_APP_STORE_URL}
ENV NEXT_PUBLIC_GOOGLE_PLAY_URL=${NEXT_PUBLIC_GOOGLE_PLAY_URL}

RUN pnpm build

# ── runtime ──────────────────────────────────────────────────────────────────
# A slim runtime, NOT the build stage.
#
# This used to be `FROM build`, carrying node_modules and the build cache into
# the shipped image: 2.72 GB. The stated reason was real — `next start` loads
# next.config.ts, which is TypeScript, so it needs the `typescript`
# devDependency at process start. `output: 'standalone'` removes that reason
# entirely: `.next/standalone/server.js` is plain JavaScript, never reads the
# config, and carries only the dependencies Next actually traced.
#
# It matters beyond tidiness: the target VPS is at 85% disk and serves live
# sites, so a multi-gigabyte image is a real risk to somebody else's uptime.
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production     PORT=3000     HOSTNAME=0.0.0.0

WORKDIR /repo

# Plain (non --system) ids, matching apps/server/Dockerfile.
RUN groupadd --gid 1001 snap     && useradd --uid 1001 --gid 1001 --no-create-home snap

# `outputFileTracingRoot` is the repo root, so standalone reproduces the
# workspace layout: server.js sits at apps/web/ with node_modules at the root.
COPY --from=build --chown=snap:snap /repo/apps/web/.next/standalone ./
# Static assets and public/ are deliberately NOT included in standalone output
# — Next expects them copied alongside, and without this every asset 404s
# while the pages themselves render, which looks like a CSS bug.
COPY --from=build --chown=snap:snap /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=snap:snap /repo/apps/web/public ./apps/web/public

USER snap
EXPOSE 3000

CMD ["node", "apps/web/server.js"]
