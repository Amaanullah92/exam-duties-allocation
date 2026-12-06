# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml)
FROM node:24-bookworm-slim AS base
ENV npm_config_fetch_retries=5 \
    npm_config_fetch_retry_maxtimeout=120000 \
    npm_config_fetch_timeout=600000
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM base AS deps
RUN --mount=type=cache,target=/root/.npm npm ci --workspace packages/engine --workspace apps/api --include-workspace-root

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/engine packages/engine
COPY apps/api apps/api
RUN npm run build -w packages/engine && npm run build -w apps/api

FROM base AS runner
ENV NODE_ENV=production
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --workspace packages/engine --workspace apps/api
COPY --from=build /repo/packages/engine/dist packages/engine/dist
COPY --from=build /repo/apps/api/dist apps/api/dist
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/index.js"]
