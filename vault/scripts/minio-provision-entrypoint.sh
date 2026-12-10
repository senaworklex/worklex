#!/bin/sh
set -eu

SECRET_FILE="/run/secrets/minio_root_password"
VAULT_ENABLED="${VAULT_ENABLED:-true}"
WAIT_TIMEOUT="${VAULT_WAIT_TIMEOUT:-60}"
MINIO_HOST="${MINIO_ENDPOINT:-http://minio:9000}"
USER="${MINIO_ROOT_USER:-admin}"

if [ "${VAULT_ENABLED}" = "true" ] || [ "${VAULT_ENABLED}" = "1" ]; then
  elapsed=0
  while [ ! -s "${SECRET_FILE}" ] && [ "${elapsed}" -lt "${WAIT_TIMEOUT}" ]; do
    echo "[minio-provision] Esperando secreto MINIO_ROOT_PASSWORD desde HashiCorp Vault (${elapsed}/${WAIT_TIMEOUT}s)..."
    sleep 2
    elapsed=$((elapsed + 2))
  done

  if [ ! -s "${SECRET_FILE}" ]; then
    echo "[minio-provision] ERROR: No se recibio ${SECRET_FILE} desde Vault." >&2
    exit 1
  fi

  PASSWORD="$(tr -d '\r\n' < "${SECRET_FILE}")"
  echo "[minio-provision] Secreto MINIO_ROOT_PASSWORD cargado desde Vault (RAM tmpfs)."
else
  PASSWORD="${MINIO_ROOT_PASSWORD:-}"
  if [ -z "${PASSWORD}" ]; then
    echo "[minio-provision] ERROR: VAULT_ENABLED=false pero MINIO_ROOT_PASSWORD no esta definido." >&2
    exit 1
  fi
  echo "[minio-provision] [DEV FALLBACK] Usando MINIO_ROOT_PASSWORD desde entorno local."
fi

echo "[minio-provision] Esperando que MinIO responda en ${MINIO_HOST}..."
retries=30
count=0
until mc alias set localminio "${MINIO_HOST}" "${USER}" "${PASSWORD}" >/dev/null 2>&1 && mc admin info localminio >/dev/null 2>&1; do
  count=$((count + 1))
  if [ "${count}" -ge "${retries}" ]; then
    echo "[minio-provision] ERROR: MinIO no respondio tras ${retries} intentos." >&2
    exit 1
  fi
  sleep 2
done

DEFAULT_BUCKET="${MINIO_DEFAULT_BUCKET:-worklex-media}"
echo "[minio-provision] Creando buckets requeridos (incluyendo ${DEFAULT_BUCKET})..."
for bucket in "${DEFAULT_BUCKET}" dictionary-audios dictionary-images dictionary-videos exam-audios exam-submissions; do
  mc mb --ignore-existing "localminio/${bucket}" >/dev/null 2>&1 || true
done

echo "[minio-provision] Aplicando politicas publicas de lectura..."
mc anonymous set download "localminio/${DEFAULT_BUCKET}" >/dev/null 2>&1 || true
mc anonymous set download localminio/dictionary-audios >/dev/null 2>&1 || true
mc anonymous set download localminio/dictionary-images >/dev/null 2>&1 || true
mc anonymous set download localminio/dictionary-videos >/dev/null 2>&1 || true

echo "[minio-provision] Sincronizando semillas multimedia si existen..."
if [ -d "/seed/dictionary-audios" ] && [ -n "$(ls -A /seed/dictionary-audios 2>/dev/null)" ]; then
  mc cp --recursive /seed/dictionary-audios/ localminio/dictionary-audios/ || true
fi
if [ -d "/seed/dictionary-images" ] && [ -n "$(ls -A /seed/dictionary-images 2>/dev/null)" ]; then
  mc cp --recursive /seed/dictionary-images/ localminio/dictionary-images/ || true
fi
if [ -d "/seed/dictionary-videos" ] && [ -n "$(ls -A /seed/dictionary-videos 2>/dev/null)" ]; then
  mc cp --recursive /seed/dictionary-videos/ localminio/dictionary-videos/ || true
fi

unset PASSWORD
echo "[minio-provision] Aprovisionamiento MinIO completado exitosamente."
exit 0
