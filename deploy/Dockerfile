FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY . .
RUN npm run build -- --webpack \
    && npm prune --omit=dev \
    && rm -f lib/site-public-preview-fixture.ts lib/site-public-preview-variants.json \
    && test ! -e lib/site-public-preview-fixture.ts \
    && test ! -e lib/site-public-preview-variants.json

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
