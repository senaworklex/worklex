#!/usr/bin/env bash
# ==============================================================================
# WorkLex SENA - Inicialización y Carga de Secretos en HashiCorp Vault
# Dominio: https://worklex.cloudsenactpi.net | IP: 172.10.1.34
# ==============================================================================
# Uso:
#   ./scripts/vault-init.sh                  # Modo interactivo / autogeneración segura
#   ./scripts/vault-init.sh --up             # Inicializa Vault, carga secretos y levanta todo el stack
#   ./scripts/vault-init.sh --unseal-only    # Solo desbloquea Vault tras un reinicio del servidor
#
# Variables opcionales (para CI/CD o carga no interactiva sin guardar en .env):
#   DJANGO_SECRET_KEY, JWT_SECRET_KEY, SUPERADMIN_PASSWORD,
#   POSTGRES_PASSWORD, KC_DB_PASSWORD, MINIO_ROOT_PASSWORD, MINIO_SECRET_KEY,
#   KEYCLOAK_PASSWORD, RESEND_API_KEY, BREVO_API_KEY, SENDGRID_API_KEY,
#   ELEVENLABS_API_KEY, EMAIL_HOST_PASSWORD
# ==============================================================================
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${PROJECT_DIR}"

COMPOSE_FILES=(
  -f docker-compose.yml
  -f docker-compose.db.yml
  -f docker-compose.media.yml
  -f docker-compose.proxy.yml
  -f docker-compose.vault.yml
  -f docker-compose.firewall.yml
  -f docker-compose.auth.yml
)

VAULT_INIT_DIR="${PROJECT_DIR}/vault/init"
VAULT_KEYS_FILE="${VAULT_INIT_DIR}/vault-keys.json"
APPROLE_DIR="${PROJECT_DIR}/vault/approle"
RUN_UP=false
UNSEAL_ONLY=false

for arg in "$@"; do
  case "${arg}" in
    --up) RUN_UP=true ;;
    --unseal-only) UNSEAL_ONLY=true ;;
    *)
      echo "Argumento desconocido: ${arg}" >&2
      echo "Uso: $0 [--up] [--unseal-only]" >&2
      exit 1
      ;;
  esac
done

# Cargar parámetros no sensibles del .env (dominio, IP, puertos)
if [ ! -f .env ]; then
  echo "[ERROR] No existe .env en ${PROJECT_DIR}. Copia .env.example a .env primero." >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source .env
set +a

mkdir -p "${VAULT_INIT_DIR}" "${APPROLE_DIR}" ./certbot/conf ./certbot/www ./proxy/logs
chmod 700 "${VAULT_INIT_DIR}" "${APPROLE_DIR}"

# Garantizar la red docker compartida
if ! docker network inspect worklex_network >/dev/null 2>&1; then
  docker network create worklex_network >/dev/null
fi

gen_secret() {
  local length="${1:-40}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 64 | tr -dc 'A-Za-z0-9@#%+=_' | head -c "${length}"
  else
    python3 -c "import secrets, string; alphabet=string.ascii_letters+string.digits+'@#%+='; print(''.join(secrets.choice(alphabet) for _ in range(${length})))"
  fi
}

vault_exec() {
  docker exec -i -e VAULT_ADDR="http://127.0.0.1:8200" "$@" worklex_vault vault
}

echo "======================================================================"
echo "  WorkLex SENA - Bootstrap de HashiCorp Vault"
echo "  Dominio: https://${DOMAIN_NAME:-worklex.cloudsenactpi.net} | IP: ${SERVER_IP:-172.10.1.34}"
echo "======================================================================"

# 1. Levantar el contenedor de Vault
echo "[1/6] Iniciando servicio HashiCorp Vault (worklex_vault)..."
docker compose "${COMPOSE_FILES[@]}" up -d vault

echo "Esperando respuesta de Vault API..."
for i in $(seq 1 30); do
  if docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault vault status >/dev/null 2>&1; then
    break
  fi
  rc=$?
  # rc=2 indica Vault arriba pero sellado/no inicializado (estado esperado)
  if [ "${rc}" -eq 2 ]; then
    break
  fi
  sleep 2
done

# 2. Inicializar Vault si aún no está inicializado
echo "[2/6] Verificando estado de inicialización y sellado..."
INIT_STATUS="$(docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault vault status -format=json 2>/dev/null || true)"
IS_INITIALIZED="$(printf '%s' "${INIT_STATUS}" | python3 -c "import sys, json; d=json.load(sys.stdin); print(str(d.get('initialized', False)).lower())" 2>/dev/null || echo "false")"
IS_SEALED="$(printf '%s' "${INIT_STATUS}" | python3 -c "import sys, json; d=json.load(sys.stdin); print(str(d.get('sealed', True)).lower())" 2>/dev/null || echo "true")"

if [ "${IS_INITIALIZED}" != "true" ]; then
  echo "  -> Vault no inicializado. Ejecutando 'vault operator init' (Shamir 3/2)..."
  docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault \
    vault operator init -key-shares=3 -key-threshold=2 -format=json > "${VAULT_KEYS_FILE}"
  chmod 600 "${VAULT_KEYS_FILE}"
  IS_SEALED="true"
  echo "  -> Claves de unseal y root token guardadas localmente en ${VAULT_KEYS_FILE} (permisos 600, gitignored)."
  echo "  -> IMPORTANTE: Haz respaldo offline seguro de ${VAULT_KEYS_FILE} y elimínalo del host cuando configures unseal externo."
fi

# 3. Desbloquear Vault (Unseal)
if [ "${IS_SEALED}" = "true" ]; then
  if [ ! -s "${VAULT_KEYS_FILE}" ]; then
    echo "[ERROR] Vault está sellado y no se encontró ${VAULT_KEYS_FILE}." >&2
    echo "Desbloquea manualmente con: docker exec -it worklex_vault vault operator unseal" >&2
    exit 1
  fi
  echo "  -> Desbloqueando Vault con 2 de 3 llaves Shamir..."
  KEY1="$(python3 -c "import json; print(json.load(open('${VAULT_KEYS_FILE}'))['unseal_keys_b64'][0])")"
  KEY2="$(python3 -c "import json; print(json.load(open('${VAULT_KEYS_FILE}'))['unseal_keys_b64'][1])")"
  docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault vault operator unseal "${KEY1}" >/dev/null
  docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault vault operator unseal "${KEY2}" >/dev/null
  unset KEY1 KEY2
  echo "  -> Vault desbloqueado correctamente."
else
  echo "  -> Vault ya se encuentra inicializado y desbloqueado."
fi

if [ "${UNSEAL_ONLY}" = "true" ]; then
  echo "[OK] Unseal completado. Reiniciando Vault Agent..."
  docker compose "${COMPOSE_FILES[@]}" up -d vault_agent
  exit 0
fi

# Obtener VAULT_TOKEN temporalmente solo para aprovisionamiento
ROOT_TOKEN="${VAULT_ROOT_TOKEN:-}"
if [ -z "${ROOT_TOKEN}" ] && [ -s "${VAULT_KEYS_FILE}" ]; then
  ROOT_TOKEN="$(python3 -c "import json; print(json.load(open('${VAULT_KEYS_FILE}'))['root_token'])")"
fi
if [ -z "${ROOT_TOKEN}" ]; then
  echo "[ERROR] Define VAULT_ROOT_TOKEN o asegúrate de tener ${VAULT_KEYS_FILE}." >&2
  exit 1
fi

# 4. Habilitar KV v2, políticas de mínimo privilegio y AppRole
echo "[3/6] Configurando KV v2, políticas y autenticación AppRole..."
docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  sh -c 'vault secrets list -format=json | grep -q "\"secret/\"" || vault secrets enable -path=secret kv-v2' >/dev/null

docker exec -i -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault policy write worklex-agent - < "${PROJECT_DIR}/vault/policies/worklex-agent.hcl" >/dev/null

docker exec -i -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault policy write worklex-backend - < "${PROJECT_DIR}/vault/policies/worklex-backend.hcl" >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  sh -c 'vault auth list -format=json | grep -q "\"approle/\"" || vault auth enable approle' >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault write auth/approle/role/worklex-agent \
    secret_id_ttl=0 \
    token_num_uses=0 \
    token_ttl=1h \
    token_max_ttl=24h \
    token_policies="worklex-agent" >/dev/null

ROLE_ID="$(docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault read -field=role_id auth/approle/role/worklex-agent/role-id)"
SECRET_ID="$(docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault write -f -field=secret_id auth/approle/role/worklex-agent/secret-id)"

printf '%s' "${ROLE_ID}" > "${APPROLE_DIR}/role_id"
printf '%s' "${SECRET_ID}" > "${APPROLE_DIR}/secret_id"
chmod 644 "${APPROLE_DIR}/role_id" "${APPROLE_DIR}/secret_id"
unset ROLE_ID SECRET_ID
echo "  -> AppRole 'worklex-agent' configurado en ${APPROLE_DIR}."

# 5. Cargar secretos en Vault KV v2 (sin imprimir ningún valor en consola)
echo "[4/6] Cargando secretos de WorkLex en Vault KV v2 (secret/worklex/*)..."
V_DJANGO_SECRET_KEY="${DJANGO_SECRET_KEY:-$(gen_secret 64)}"
V_JWT_SECRET_KEY="${JWT_SECRET_KEY:-$(gen_secret 64)}"
V_SUPERADMIN_PASSWORD="${SUPERADMIN_PASSWORD:-$(gen_secret 24)}"
V_POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-$(gen_secret 32)}"
V_KC_DB_PASSWORD="${KC_DB_PASSWORD:-${V_POSTGRES_PASSWORD}}"
V_MINIO_ROOT_PASSWORD="${MINIO_ROOT_PASSWORD:-$(gen_secret 32)}"
V_MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-${V_MINIO_ROOT_PASSWORD}}"
V_KEYCLOAK_PASSWORD="${KEYCLOAK_PASSWORD:-$(gen_secret 24)}"
V_RESEND_API_KEY="${RESEND_API_KEY:-}"
V_BREVO_API_KEY="${BREVO_API_KEY:-}"
V_SENDGRID_API_KEY="${SENDGRID_API_KEY:-}"
V_ELEVENLABS_API_KEY="${ELEVENLABS_API_KEY:-}"
V_EMAIL_HOST_PASSWORD="${EMAIL_HOST_PASSWORD:-}"

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault kv put secret/worklex/app \
    DJANGO_SECRET_KEY="${V_DJANGO_SECRET_KEY}" \
    JWT_SECRET_KEY="${V_JWT_SECRET_KEY}" \
    SUPERADMIN_PASSWORD="${V_SUPERADMIN_PASSWORD}" >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault kv put secret/worklex/db \
    POSTGRES_PASSWORD="${V_POSTGRES_PASSWORD}" \
    DB_PASSWORD="${V_POSTGRES_PASSWORD}" \
    KC_DB_PASSWORD="${V_KC_DB_PASSWORD}" >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault kv put secret/worklex/minio \
    MINIO_ROOT_PASSWORD="${V_MINIO_ROOT_PASSWORD}" \
    MINIO_SECRET_KEY="${V_MINIO_SECRET_KEY}" >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault kv put secret/worklex/auth \
    KEYCLOAK_PASSWORD="${V_KEYCLOAK_PASSWORD}" \
    KC_DB_PASSWORD="${V_KC_DB_PASSWORD}" >/dev/null

docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="${ROOT_TOKEN}" worklex_vault \
  vault kv put secret/worklex/integrations \
    RESEND_API_KEY="${V_RESEND_API_KEY}" \
    BREVO_API_KEY="${V_BREVO_API_KEY}" \
    SENDGRID_API_KEY="${V_SENDGRID_API_KEY}" \
    ELEVENLABS_API_KEY="${V_ELEVENLABS_API_KEY}" \
    EMAIL_HOST_PASSWORD="${V_EMAIL_HOST_PASSWORD}" >/dev/null

unset ROOT_TOKEN V_DJANGO_SECRET_KEY V_JWT_SECRET_KEY V_SUPERADMIN_PASSWORD \
      V_POSTGRES_PASSWORD V_KC_DB_PASSWORD V_MINIO_ROOT_PASSWORD \
      V_MINIO_SECRET_KEY V_KEYCLOAK_PASSWORD V_RESEND_API_KEY \
      V_BREVO_API_KEY V_SENDGRID_API_KEY V_ELEVENLABS_API_KEY V_EMAIL_HOST_PASSWORD

echo "  -> Secretos escritos en Vault KV v2:"
echo "     - secret/worklex/app (DJANGO_SECRET_KEY, JWT_SECRET_KEY, SUPERADMIN_PASSWORD)"
echo "     - secret/worklex/db (POSTGRES_PASSWORD, DB_PASSWORD, KC_DB_PASSWORD)"
echo "     - secret/worklex/minio (MINIO_ROOT_PASSWORD, MINIO_SECRET_KEY)"
echo "     - secret/worklex/auth (KEYCLOAK_PASSWORD, KC_DB_PASSWORD)"
echo "     - secret/worklex/integrations (RESEND_API_KEY, BREVO_API_KEY, SENDGRID_API_KEY, ELEVENLABS_API_KEY, EMAIL_HOST_PASSWORD)"

# 6. Iniciar Vault Agent y verificar renderizado en RAM
echo "[5/6] Iniciando Vault Agent (worklex_vault_agent)..."
docker compose "${COMPOSE_FILES[@]}" up -d vault_agent

for i in $(seq 1 20); do
  if docker exec worklex_vault_agent sh -c '[ -s /run/secrets/db/postgres_password ] && [ -s /run/secrets/minio/minio_root_password ] && [ -s /run/secrets/backend/backend.env ]'; then
    echo "  -> Secretos renderizados en volúmenes tmpfs (RAM) correctamente."
    break
  fi
  sleep 2
done

if [ "${RUN_UP}" = "true" ]; then
  echo "[6/6] Reconstruyendo y levantando todos los servicios con Docker Compose..."
  docker compose "${COMPOSE_FILES[@]}" up -d --build
  echo "======================================================================"
  echo "  ¡WorkLex SENA desplegado con HashiCorp Vault!"
  echo "  URL Pública: https://${DOMAIN_NAME:-worklex.cloudsenactpi.net}"
  echo "  IP Servidor: ${SERVER_IP:-172.10.1.34}"
  echo "======================================================================"
else
  echo "[6/6] Vault listo. Ahora puedes levantar el stack completo con:"
  echo "  docker compose -f docker-compose.yml -f docker-compose.db.yml -f docker-compose.media.yml -f docker-compose.proxy.yml -f docker-compose.vault.yml -f docker-compose.firewall.yml -f docker-compose.auth.yml up -d --build"
fi
