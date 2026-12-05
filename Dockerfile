# syntax=docker/dockerfile:1.7
# Imágenes: --target web (Next.js standalone) y --target worker (cron + migraciones)

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------- Web ----------
FROM base AS deps-web
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --filter "@chambea/web..."

FROM deps-web AS build-web
COPY tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/web apps/web
# NEXT_PUBLIC_* se incrustan en el JS durante el build: deben llegar como build args.
ARG SITE_URL
ARG SITE_NAME=ChambeaPE
ARG CONTACT_EMAIL
ARG NEXT_PUBLIC_ADSENSE_CLIENT=""
ARG NEXT_PUBLIC_AD_SLOT_TOP=""
ARG NEXT_PUBLIC_AD_SLOT_INFEED=""
ARG NEXT_PUBLIC_AD_INFEED_LAYOUT_KEY=""
ARG NEXT_PUBLIC_AD_SLOT_ARTICULO=""
ARG NEXT_PUBLIC_GA_ID=""
# Sin BD durante el build: la portada se genera vacía y se revalida al arrancar (deploy.sh).
ENV BUILD_SIN_BD=1
RUN pnpm --filter @chambea/web build

FROM node:24-alpine AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build-web --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build-web --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build-web --chown=node:node /app/apps/web/public ./apps/web/public
# Carpeta de caché ISR escribible (el volumen hereda este dueño al crearse)
RUN mkdir -p apps/web/.next/cache && chown -R node:node apps/web/.next
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:3000/robots.txt >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]

# ---------- Worker (también corre migraciones y semilla) ----------
FROM base AS worker
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --filter "@chambea/worker..."
COPY packages/core packages/core
COPY apps/worker apps/worker
ENV NODE_ENV=production
# Carpeta del volumen de PDF archivados: escribible por "node" (el volumen hereda este dueño al crearse).
RUN mkdir -p /app/documentos && chown node:node /app/documentos
WORKDIR /app/apps/worker
USER node
CMD ["node", "--import", "tsx", "src/index.ts"]
