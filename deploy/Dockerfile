FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
RUN npm ci --no-audit --no-fund
COPY apps/web/ apps/web/
ENV NEXT_PUBLIC_SG_DISABLE_DEMO=1
RUN npm run db:generate && BETTER_AUTH_SECRET="$(openssl rand -hex 32)" NODE_OPTIONS=--max-old-space-size=1536 npm run build \
    && rm -rf apps/web/.next/cache && mkdir -p apps/web/.next/cache && chown node:node apps/web/.next/cache
ENV NODE_ENV=production
USER node
WORKDIR /srv/apps/web
CMD ["node", "../../node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3210"]
