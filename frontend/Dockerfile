# ─── HMI-ASRS V2 operator screen (Vite + React) image ──────────────────────
#
# Two stages: build the static bundle with Node, then serve it with nginx.
# Unlike the V3 kiosk (Next.js, which needs its own Node server), this
# frontend is a plain Vite SPA: `npm run build` produces static files in
# dist/, so the shipped image carries no Node runtime and no source.

# ── Stage 1: build ────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app

# package-lock.json with package.json so `npm ci` installs the exact resolved
# tree. Its own layer, so touching application code does not reinstall.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# `tsc -b && vite build`: the type check is part of the build, so a release
# cannot be produced from code that does not type-check.
RUN npm run build

# ── Stage 2: serve ────────────────────────────────────────────────────────
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80 8090
