# frontend/Dockerfile

FROM node:20-bookworm-slim

WORKDIR /app

# Herramienta ligera para healthcheck HTTP rápido (<20ms) y certificados CA
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ARG DOMAIN_NAME=worklex.cloudsenactpi.net
ARG SERVER_IP=172.10.1.34
ARG FRONTEND_MODE=production
ARG VITE_API_URL=/api
ARG VITE_MEDIA_URL=
ARG VITE_HMR_HOST=worklex.cloudsenactpi.net
ARG VITE_HMR_PROTOCOL=wss
ARG VITE_HMR_CLIENT_PORT=443

ENV NODE_OPTIONS="--max-old-space-size=4096"
ENV DOMAIN_NAME=${DOMAIN_NAME}
ENV SERVER_IP=${SERVER_IP}
ENV FRONTEND_MODE=${FRONTEND_MODE}
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_MEDIA_URL=${VITE_MEDIA_URL}
ENV VITE_HMR_HOST=${VITE_HMR_HOST}
ENV VITE_HMR_PROTOCOL=${VITE_HMR_PROTOCOL}
ENV VITE_HMR_CLIENT_PORT=${VITE_HMR_CLIENT_PORT}

COPY package*.json ./
RUN npm ci || npm install

COPY . .

# Garantizar finales de línea LF, permisos de ejecución y purgar cachés previas de Vite/dist
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh \
    && chmod +x /app/docker-entrypoint.sh \
    && rm -rf /app/node_modules/.vite /app/dist

EXPOSE 5173

ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]
