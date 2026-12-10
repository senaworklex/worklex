#!/bin/sh
set -eu

VAULT_ENABLED="${VAULT_ENABLED:-true}"
WAIT_TIMEOUT="${VAULT_WAIT_TIMEOUT:-60}"
SECRETS_FILE="${VAULT_SECRETS_FILE:-/run/secrets/backend.env}"

if [ "${VAULT_ENABLED}" = "true" ] || [ "${VAULT_ENABLED}" = "1" ]; then
  if [ -z "${VAULT_TOKEN:-}" ] && [ ! -s "/vault/approle/role_id" ]; then
    elapsed=0
    while [ ! -s "${SECRETS_FILE}" ] && [ "${elapsed}" -lt "${WAIT_TIMEOUT}" ]; do
      echo "[backend-vault] Esperando secretos de backend desde HashiCorp Vault (${elapsed}/${WAIT_TIMEOUT}s)..."
      sleep 2
      elapsed=$((elapsed + 2))
    done

    if [ ! -s "${SECRETS_FILE}" ]; then
      echo "[backend-vault] ERROR: No se recibieron secretos en ${SECRETS_FILE} desde HashiCorp Vault." >&2
      echo "[backend-vault] Ejecuta ./scripts/vault-init.sh para inicializar y desbloquear Vault." >&2
      exit 1
    fi
    echo "[backend-vault] Secretos de backend disponibles en RAM (${SECRETS_FILE})."
  fi
fi

echo "Esperando PostgreSQL en ${POSTGRES_HOST:-worklex_persistencia}:${POSTGRES_PORT:-5432}..."
until python -c "import socket; s = socket.socket(); s.connect(('${POSTGRES_HOST:-worklex_persistencia}', int('${POSTGRES_PORT:-5432}'))); s.close()" 2>/dev/null; do
  sleep 1
done
echo "PostgreSQL disponible."

echo "Ejecutando migraciones de base de datos..."
(python manage.py migrate --noinput || python manage.py migrate --fake-initial --noinput || python manage.py migrate --fake --noinput || true)

echo "Recopilando archivos estaticos de Django (collectstatic)..."
python manage.py collectstatic --noinput

echo "Aprovisionando buckets y semillas multimedia en SeaweedFS S3 (boto3)..."
(python manage.py provision_s3_storage --timeout 30 || true)

echo "Inicializando diccionarios tecnicos SENA (ADSO, Mecanica, Multimedia)..."
(python manage.py seed_all_dictionaries || python manage.py import_adso_dictionary || python manage.py seed_adso_dictionary || true)
(python manage.py create_superadmin || true)
(python manage.py upload_adso_assets || true)

exec "$@"
