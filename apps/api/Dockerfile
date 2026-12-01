FROM node:24-alpine AS base
RUN apk add --no-cache ca-certificates openssl
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --prefer-offline --maxsockets=8 --fetch-timeout=45000
COPY apps/api/prisma/ apps/api/prisma/
RUN npm run prisma:generate

FROM build AS migrate
USER node
CMD ["npm", "--workspace=@mednex/api", "run", "prisma:deploy"]

FROM build AS production-deps
RUN npm prune --omit=dev --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=production-deps /app/node_modules/ node_modules/
COPY apps/api/package.json apps/api/
COPY apps/api/src/ apps/api/src/
COPY apps/api/prisma/seed.js apps/api/prisma/seed.js
COPY packages/contracts/ packages/contracts/
WORKDIR /app/apps/api
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
