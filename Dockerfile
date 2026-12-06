# One image for production: the API, which also serves the built frontend from
# its own origin. Railway detects this file at the repo root and builds it.

FROM node:22-slim AS base
# Prisma's migration engine needs OpenSSL, which the slim image does not ship.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Same origin: the API serves this bundle, so requests use relative paths.
ENV VITE_API_URL=/
RUN npm run build

FROM base AS server
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
# postinstall runs `prisma generate`, which needs the schema and its config.
COPY server/prisma ./prisma
COPY server/prisma7.config.ts ./
RUN npm ci
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /app/server
# Dev dependencies stay: the Prisma CLI runs `migrate deploy` before each release.
COPY --from=server /app/server/package.json ./
COPY --from=server /app/server/node_modules ./node_modules
COPY --from=server /app/server/prisma ./prisma
COPY --from=server /app/server/prisma7.config.ts ./
COPY --from=server /app/server/dist ./dist
COPY --from=web /app/web/dist /app/web/dist
ENV WEB_DIST_DIR=/app/web/dist

# Railway passes its variables to build args declared here. Last, so a new
# commit does not invalidate the cached layers above.
ARG RAILWAY_GIT_COMMIT_SHA
ENV GIT_COMMIT=${RAILWAY_GIT_COMMIT_SHA}

USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]
