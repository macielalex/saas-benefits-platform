# Imagem única dos serviços de backend. Cada contêiner escolhe o próprio processo pelo comando
# (HTTP, worker, cron), como no blueprint. Roda TypeScript com tsx; é uma escolha de demonstração.
FROM node:22-bookworm-slim
WORKDIR /app

# Prisma precisa de OpenSSL e dos binários do engine, por isso a base é Debian e não Alpine.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx prisma generate --schema services/auth-service/prisma/schema.prisma \
 && npx prisma generate --schema services/billing-service/prisma/schema.prisma

CMD ["node", "--import", "tsx", "--import", "@opentelemetry/instrumentation/hook.mjs", "services/core-service/src/http.ts"]
