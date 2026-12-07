# Build image
FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN corepack enable

COPY . .

RUN pnpm install --frozen-lockfile --filter "./apps/edge/sync..."
RUN pnpm --filter "./apps/edge/sync" build
# Collects the packages that cannot be bundled
RUN pnpm --filter "./apps/edge/sync" deploy --legacy --prod /deploy

# Production image
FROM node:24-bookworm-slim

WORKDIR /app

COPY --from=build /deploy/package.json ./
COPY --from=build /deploy/node_modules ./node_modules
COPY --from=build /app/apps/edge/sync/dist ./
COPY --from=build /app/apps/edge/sync/drizzle ./drizzle

ENV NODE_ENV=production
# The git commit, shown as the firmware in the fleet panel
ARG VERSION=dev
ENV FIRMWARE_VERSION=$VERSION

CMD ["node", "--enable-source-maps", "index.js"]
