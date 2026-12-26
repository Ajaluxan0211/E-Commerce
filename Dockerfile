# ==========================================================
# AUREXA Multi-Stage Production Dockerfile
# Unified React 19 (Vite 6) Frontend + Express 5 + libSQL/Turso + Cloudinary
# Compatible with Render Free ($0/mo), Fly.io, and Railway
# ==========================================================

# ---------- Stage 1: Build Frontend Production Bundle ----------
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---------- Stage 2: Production Backend & Static SPA Runtime ----------
FROM node:22-bookworm-slim AS production

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy backend source & built frontend static bundle (including bundled /images/*)
COPY backend/src ./src
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    TRUST_PROXY=1 \
    SERVE_FRONTEND=true \
    FRONTEND_DIST_DIR=/app/frontend/dist

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--no-warnings", "src/server.js"]
