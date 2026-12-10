#!/bin/sh
set -eu

VAULT_ENABLED="${VAULT_ENABLED:-true}"
VAULT_ADDR="${VAULT_ADDR:-http://worklex_vault:8200}"
export VAULT_ADDR

if [ "${VAULT_ENABLED}" != "true" ] && [ "${VAULT_ENABLED}" != "1" ]; then
  echo "[vault-agent] VAULT_ENABLED=${VAULT_ENABLED}: modo desarrollo local sin Vault. Agente en espera."
  while true; do sleep 3600; done
fi

echo "[vault-agent] Esperando inicializacion y unseal de Vault en ${VAULT_ADDR}..."
until vault status >/dev/null 2>&1; do
  sleep 2
done

echo "[vault-agent] Vault operativo y desbloqueado. Verificando credenciales AppRole..."
until [ -s /vault/approle/role_id ] && [ -s /vault/approle/secret_id ]; do
  echo "[vault-agent] Esperando /vault/approle/role_id y secret_id (ejecuta ./scripts/vault-init.sh)..."
  sleep 3
done

echo "[vault-agent] Iniciando Vault Agent para renderizado de secretos en RAM (/run/secrets)..."
exec vault agent -config=/vault/config/agent.hcl
