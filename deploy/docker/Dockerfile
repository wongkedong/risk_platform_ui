# Multi-stage build: build Vue 3 SPA with pnpm, then serve only static files via Nginx.
FROM node:20-alpine AS builder

WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

RUN pnpm install --frozen-lockfile

ARG VITE_CUST_EXT=
ENV VITE_CUST_EXT=${VITE_CUST_EXT}

RUN pnpm --filter @risk-platform/risk-portal build

FROM nginx:1.27-alpine AS runtime

COPY deploy/nginx/risk-platform.conf /etc/nginx/nginx.conf
COPY --from=builder /app/apps/risk-portal/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
