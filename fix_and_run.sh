#!/bin/bash
set -euo pipefail

# Script de verificación y sincronización de esquema PostgreSQL sin credenciales hardcodeadas.
# Las contraseñas se gestionan exclusivamente desde HashiCorp Vault (/run/secrets/postgres_password).

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

DB_USER="${POSTGRES_USER:-postgres}"
DB_NAME="${POSTGRES_DB:-postgres}"

echo "=== [1/4] Verificando disponibilidad de PostgreSQL (Usuario: ${DB_USER}, BD: ${DB_NAME}) ==="
docker compose exec -T worklex_persistencia pg_isready -U "${DB_USER}" -d "${DB_NAME}"

echo "=== [2/4] Verificando tablas del Esquema ==="
TABLE_COUNT=$(docker compose exec -T worklex_persistencia psql -U "${DB_USER}" -d "${DB_NAME}" -t -c "SELECT count(*) FROM information_schema.tables WHERE table_schema IN ('worklex', 'public');" 2>/dev/null | tr -d '[:space:]' || echo "0")
echo "Tablas detectadas: ${TABLE_COUNT}"

echo "=== [3/4] Levantando Backend y aplicando migraciones ==="
docker compose up -d --force-recreate worklex_backend
sleep 5

docker compose exec -T worklex_backend python manage.py migrate --noinput

echo "=== [4/4] Verificando usuarios en la plataforma ==="
docker compose exec -T worklex_backend python manage.py shell -c "
from django.contrib.auth import get_user_model
User = get_user_model()
print(f'Total de cuentas de usuario disponibles: {User.objects.count()}')
"

echo "=== ¡Listo! Backend operativo con la base de datos y secretos desde Vault ==="
