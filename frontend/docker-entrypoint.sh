#!/bin/sh
set -eu

MODE="${FRONTEND_MODE:-production}"
PORT="${VITE_PORT:-5173}"

# Si el volumen frontend_node_modules tiene binarios nativos faltantes o de otra ABI (ej. musl -> glibc), reinstalar
if [ ! -x /app/node_modules/.bin/vite ] || ! /app/node_modules/.bin/vite --version >/dev/null 2>&1; then
  echo "[frontend] Reconstruyendo dependencias nativas de node_modules para esta arquitectura..."
  npm ci || npm install
fi

# Limpiar caché previa de Vite para garantizar consumo de variables actuales
rm -rf /app/node_modules/.vite

if [ "${MODE}" = "development" ] || [ "${MODE}" = "dev" ]; then
  echo "[frontend] Iniciando en modo DESARROLLO (Vite dev server + HMR en puerto ${PORT})..."
  exec npm run dev -- --host 0.0.0.0 --port "${PORT}" --force
else
  echo "[frontend] Compilando build de PRODUCCION (sin WebSocket HMR de desarrollo)..."
  rm -rf /app/dist
  npm run build
  echo "[frontend] Sirviendo SPA de produccion en puerto ${PORT} (vite preview)..."
  exec npx vite preview --host 0.0.0.0 --port "${PORT}" --strictPort
fi
