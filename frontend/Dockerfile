# frontend/Dockerfile

FROM node:20-alpine

WORKDIR /app

ARG DOMAIN_NAME=worklex.cloudsenactpi.net
ARG SERVER_IP=172.10.1.34
ARG VITE_API_URL=/api
ARG VITE_MEDIA_URL=https://worklex.cloudsenactpi.net
ARG VITE_HMR_HOST=worklex.cloudsenactpi.net
ARG VITE_HMR_PROTOCOL=wss
ARG VITE_HMR_CLIENT_PORT=443

ENV NODE_OPTIONS="--max-old-space-size=4096"
ENV DOMAIN_NAME=${DOMAIN_NAME}
ENV SERVER_IP=${SERVER_IP}
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_MEDIA_URL=${VITE_MEDIA_URL}
ENV VITE_HMR_HOST=${VITE_HMR_HOST}
ENV VITE_HMR_PROTOCOL=${VITE_HMR_PROTOCOL}
ENV VITE_HMR_CLIENT_PORT=${VITE_HMR_CLIENT_PORT}

COPY package*.json ./
RUN npm ci || npm install

COPY . .

# Purgar cualquier caché previa de Vite/dist para evitar rutas o variables obsoletas
RUN rm -rf /app/node_modules/.vite /app/dist

CMD ["sh", "-c", "rm -rf /app/node_modules/.vite && npm run dev -- --host 0.0.0.0 --force"]
