# Imagem dos serviços de backend, em estágios:
#  - build:   instala tudo, gera os clientes Prisma e compila os processos em dist/.
#  - tools:   o build com tsx e Prisma CLI, usado só pelas migrações e seeds.
#  - runtime: apenas o JavaScript compilado e as dependências de produção. Imagem final dos serviços.

FROM node:22-bookworm-slim AS base
# Prisma precisa de OpenSSL; por isso a base é Debian e não Alpine.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate --schema services/auth-service/prisma/schema.prisma \
 && npx prisma generate --schema services/billing-service/prisma/schema.prisma \
 && node scripts/build.mjs

FROM build AS tools
CMD ["npx", "tsx", "scripts/migrate.ts"]

FROM base AS runtime
ENV NODE_ENV=development
COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
RUN npm prune --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/generated ./generated
CMD ["node", "--import", "@opentelemetry/instrumentation/hook.mjs", "dist/core-http.mjs"]
