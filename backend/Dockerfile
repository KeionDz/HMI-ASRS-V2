# ─── HMI-ASRS V2 backend (Express + PostgreSQL) image ──────────────────────
#
# Two stages: compile TypeScript, then run the compiled JavaScript with only
# the runtime packages. On start it applies any new database migrations, then
# starts the API (docker-entrypoint.sh). The client PC never builds this.

# ── Stage 1: build ────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
# No source maps: node-pg-migrate would try to load *.js.map files in the
# migrations folder as migrations.
RUN npx tsc --sourceMap false

# ── Stage 2: run ──────────────────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY docker-entrypoint.sh ./
RUN mkdir -p /data/event-inbox && chown -R node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --retries=12 --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/health >/dev/null 2>&1 || exit 1
CMD ["sh", "./docker-entrypoint.sh"]
