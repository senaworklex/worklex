#!/bin/sh
set -eu

SECRET_FILE="/run/secrets/minio_root_password"
VAULT_ENABLED="${VAULT_ENABLED:-true}"
WAIT_TIMEOUT="${VAULT_WAIT_TIMEOUT:-60}"

if [ "${VAULT_ENABLED}" = "true" ] || [ "${VAULT_ENABLED}" = "1" ]; then
  elapsed=0
  while [ ! -s "${SECRET_FILE}" ] && [ "${elapsed}" -lt "${WAIT_TIMEOUT}" ]; do
    echo "[minio-vault] Esperando secreto MINIO_ROOT_PASSWORD desde HashiCorp Vault (${elapsed}/${WAIT_TIMEOUT}s)..."
    sleep 2
    elapsed=$((elapsed + 2))
  done

  if [ ! -s "${SECRET_FILE}" ]; then
    echo "[minio-vault] ERROR: No se recibio ${SECRET_FILE} desde Vault. Inicializa Vault con ./scripts/vault-init.sh" >&2
    exit 1
  fi

  export MINIO_ROOT_PASSWORD_FILE="minio_root_password"
  unset MINIO_ROOT_PASSWORD || true
  echo "[minio-vault] Secreto MINIO_ROOT_PASSWORD cargado desde Vault (RAM tmpfs)."
else
  if [ -z "${MINIO_ROOT_PASSWORD:-}" ] && [ -z "${MINIO_ROOT_PASSWORD_FILE:-}" ]; then
    echo "[minio-vault] ERROR: VAULT_ENABLED=false pero MINIO_ROOT_PASSWORD no esta definido en entorno local." >&2
    exit 1
  fi
  echo "[minio-vault] [DEV FALLBACK] Usando MINIO_ROOT_PASSWORD desde entorno local."
fi

exec /usr/bin/docker-entrypoint.sh "$@"
