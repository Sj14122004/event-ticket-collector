# syntax=docker/dockerfile:1

# ---- build: the React app, as static files ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Optional, baked in at build time. Blank turns Google sign-in / Turnstile off.
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_API_URL="" \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID \
    VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
RUN npm run build

# ---- runtime: nginx serves the app and forwards /api to the backend ----
FROM nginxinc/nginx-unprivileged:1.29-alpine
# Where /api goes (required) and the port to serve on (Render sets PORT itself).
ENV API_UPSTREAM="" \
    PORT=8080
COPY --chown=101:101 nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
COPY --chmod=755 docker-check-upstream.sh /docker-entrypoint.d/05-check-upstream.sh
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- "http://127.0.0.1:${PORT}/" >/dev/null || exit 1
