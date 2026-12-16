FROM node:24-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/gateway/package.json apps/gateway/
RUN pnpm install --frozen-lockfile --filter @orbita/gateway...

COPY tsconfig.base.json ./
COPY apps/gateway apps/gateway
RUN pnpm --filter @orbita/gateway build
# A imagem final leva só as dependências de produção.
RUN pnpm --filter @orbita/gateway deploy --legacy --prod /out

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/gateway/dist ./dist
USER node
CMD ["node", "dist/server.js"]
