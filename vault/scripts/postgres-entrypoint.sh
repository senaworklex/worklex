#!/bin/sh
set -eu

SECRET_FILE="/run/secrets/postgres_password"
VAULT_ENABLED="${VAULT_ENABLED:-true}"
WAIT_TIMEOUT="${VAULT_WAIT_TIMEOUT:-60}"

if [ "${VAULT_ENABLED}" = "true" ] || [ "${VAULT_ENABLED}" = "1" ]; then
  elapsed=0
  while [ ! -s "${SECRET_FILE}" ] && [ "${elapsed}" -lt "${WAIT_TIMEOUT}" ]; do
    echo "[postgres-vault] Esperando secreto POSTGRES_PASSWORD desde HashiCorp Vault (${elapsed}/${WAIT_TIMEOUT}s)..."
    sleep 2
    elapsed=$((elapsed + 2))
  done

  if [ ! -s "${SECRET_FILE}" ]; then
    echo "[postgres-vault] ERROR: No se recibio ${SECRET_FILE} desde Vault. Inicializa Vault con ./scripts/vault-init.sh" >&2
    exit 1
  fi

  export POSTGRES_PASSWORD_FILE="${SECRET_FILE}"
  unset POSTGRES_PASSWORD || true
  echo "[postgres-vault] Secreto POSTGRES_PASSWORD cargado desde Vault (RAM tmpfs)."
else
  if [ -z "${POSTGRES_PASSWORD:-}" ] && [ -z "${POSTGRES_PASSWORD_FILE:-}" ]; then
    echo "[postgres-vault] ERROR: VAULT_ENABLED=false pero POSTGRES_PASSWORD no esta definido en entorno local." >&2
    exit 1
  fi
  echo "[postgres-vault] [DEV FALLBACK] Usando POSTGRES_PASSWORD desde entorno local."
fi

exec docker-entrypoint.sh "$@"
