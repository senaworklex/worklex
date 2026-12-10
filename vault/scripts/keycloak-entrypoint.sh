#!/bin/sh
set -eu

SECRET_FILE="/run/secrets/keycloak.env"
VAULT_ENABLED="${VAULT_ENABLED:-true}"
WAIT_TIMEOUT="${VAULT_WAIT_TIMEOUT:-60}"

if [ "${VAULT_ENABLED}" = "true" ] || [ "${VAULT_ENABLED}" = "1" ]; then
  elapsed=0
  while [ ! -s "${SECRET_FILE}" ] && [ "${elapsed}" -lt "${WAIT_TIMEOUT}" ]; do
    echo "[keycloak-vault] Esperando secretos de Keycloak desde HashiCorp Vault (${elapsed}/${WAIT_TIMEOUT}s)..."
    sleep 2
    elapsed=$((elapsed + 2))
  done

  if [ ! -s "${SECRET_FILE}" ]; then
    echo "[keycloak-vault] ERROR: No se recibio ${SECRET_FILE} desde Vault. Inicializa Vault con ./scripts/vault-init.sh" >&2
    exit 1
  fi

  while IFS= read -r line || [ -n "${line}" ]; do
    case "${line}" in
      ''|'#'*) continue ;;
    esac
    key="${line%%=*}"
    val="${line#*=}"
    val="$(printf '%s' "${val}" | tr -d '\r')"
    case "${key}" in
      KEYCLOAK_ADMIN_PASSWORD|KC_DB_PASSWORD)
        export "${key}=${val}"
        ;;
    esac
  done < "${SECRET_FILE}"

  if [ -z "${KEYCLOAK_ADMIN_PASSWORD:-}" ]; then
    echo "[keycloak-vault] ERROR: KEYCLOAK_ADMIN_PASSWORD vacio en secreto de Vault." >&2
    exit 1
  fi
  echo "[keycloak-vault] Secretos KEYCLOAK_ADMIN_PASSWORD y KC_DB_PASSWORD cargados desde Vault (RAM tmpfs)."
else
  if [ -z "${KEYCLOAK_ADMIN_PASSWORD:-}" ]; then
    echo "[keycloak-vault] ERROR: VAULT_ENABLED=false pero KEYCLOAK_ADMIN_PASSWORD no esta definido." >&2
    exit 1
  fi
  echo "[keycloak-vault] [DEV FALLBACK] Usando credenciales de Keycloak desde entorno local."
fi

exec /opt/keycloak/bin/kc.sh "$@"
