FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund
COPY scripts/check-public.mjs scripts/check-public.mjs
COPY apps apps
COPY packages packages
ENV EXPO_OFFLINE=1
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --workspace=@cro/api --no-audit --no-fund
ENV NODE_ENV=production
COPY --from=build /app/apps/api/src apps/api/src
COPY --from=build /app/apps/mobile/dist apps/mobile/dist
COPY --from=build /app/packages/shared packages/shared
RUN mkdir -p /app/.local/secure/mail && chown -R node:node /app/.local
USER node
EXPOSE 4100
# Node runs as the main process so it receives the stop signal.
CMD ["node","--import","tsx","apps/api/src/server.ts"]
