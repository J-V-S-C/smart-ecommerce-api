FROM node:24-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS build

RUN npm install -g pnpm@10.33.0

COPY package.json pnpm-lock.yaml ./
COPY scripts/install-hooks.mjs ./scripts/install-hooks.mjs
RUN HUSKY=0 pnpm install --frozen-lockfile

COPY prisma.config.ts tsconfig.json tsconfig.build.json ./
COPY prisma ./prisma
COPY src ./src
RUN pnpm build

FROM build AS migrate

CMD ["pnpm", "db:deploy"]

FROM build AS production-dependencies
RUN HUSKY=0 pnpm prune --prod

FROM base AS runtime

COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist

USER node
CMD ["node", "dist/server.js"]
