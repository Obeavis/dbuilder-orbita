FROM node:24-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV NEXT_TELEMETRY_DISABLED=1
# O e2e não roda dentro da imagem.
ENV CYPRESS_INSTALL_BINARY=0
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/office/package.json apps/office/
RUN pnpm install --frozen-lockfile --filter @orbita/office...

COPY tsconfig.base.json ./
COPY apps/office apps/office
RUN pnpm --filter @orbita/office build

FROM node:24-slim
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/apps/office/.next/standalone ./
COPY --from=build /repo/apps/office/.next/static ./apps/office/.next/static
USER node
CMD ["node", "apps/office/server.js"]
