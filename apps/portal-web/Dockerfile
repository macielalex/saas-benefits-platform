# Build do portal (Vite) servido por nginx. A URL dos serviços entra no build (VITE_*).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_AUTH_URL=http://localhost:4020
ARG VITE_CORE_URL=http://localhost:4010
ARG VITE_BILLING_URL=http://localhost:4030
ARG VITE_GATEWAY_URL=http://localhost:4040
ENV VITE_AUTH_URL=$VITE_AUTH_URL VITE_CORE_URL=$VITE_CORE_URL VITE_BILLING_URL=$VITE_BILLING_URL VITE_GATEWAY_URL=$VITE_GATEWAY_URL
RUN npx vite build apps/portal-web --outDir /app/dist-portal --emptyOutDir

FROM nginx:1.27-alpine
COPY apps/portal-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist-portal /usr/share/nginx/html
EXPOSE 80
