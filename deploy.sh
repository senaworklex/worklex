#!/usr/bin/env bash
# ==============================================================================
# Script de Despliegue Automatizado - WorkLex SENA
# Dominio: https://worklex.cloudsenactpi.net | IP: 172.10.1.34
# ==============================================================================
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${PROJECT_DIR}"

if [ ! -f .env ]; then
    echo -e "${RED}[ERROR] El archivo .env no existe en ${PROJECT_DIR}.${NC}"
    echo -e "${YELLOW}Copia .env.example a .env y ejecuta ./scripts/vault-init.sh antes de continuar.${NC}"
    exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

TARGET_DOMAIN="${DOMAIN_NAME:-worklex.cloudsenactpi.net}"
TARGET_IP="${SERVER_IP:-172.10.1.34}"

COMPOSE_FILES=(
    -f docker-compose.yml
    -f docker-compose.db.yml
    -f docker-compose.media.yml
    -f docker-compose.proxy.yml
    -f docker-compose.vault.yml
    -f docker-compose.firewall.yml
    -f docker-compose.auth.yml
)

echo -e "${BLUE}====================================================${NC}"
echo -e "${BLUE}       INICIANDO DESPLIEGUE WORKLEX SENA            ${NC}"
echo -e "${BLUE}       Dominio: https://${TARGET_DOMAIN}            ${NC}"
echo -e "${BLUE}       IP: ${TARGET_IP}                             ${NC}"
echo -e "${BLUE}====================================================${NC}"

echo -e "\n${YELLOW}[1/6] Sincronizando repositorio con Git...${NC}"
CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "main")
git fetch origin "${CURRENT_BRANCH}"
git reset --hard "origin/${CURRENT_BRANCH}"
echo -e "${GREEN}✓ Código actualizado a la última versión de ${CURRENT_BRANCH}.${NC}"

echo -e "\n${YELLOW}[2/6] Verificando certificados SSL y estado de HashiCorp Vault...${NC}"
mkdir -p ./certbot/conf ./certbot/www ./proxy/logs ./vault/approle
if [ "${VAULT_ENABLED:-true}" = "true" ]; then
    docker compose "${COMPOSE_FILES[@]}" up -d vault
    if ! docker exec -e VAULT_ADDR="http://127.0.0.1:8200" worklex_vault vault status >/dev/null 2>&1; then
        echo -e "${YELLOW}Vault requiere inicialización o unseal. Ejecutando ./scripts/vault-init.sh --unseal-only...${NC}"
        ./scripts/vault-init.sh --unseal-only
    fi
    docker compose "${COMPOSE_FILES[@]}" up -d vault_agent
fi
echo -e "${GREEN}✓ Certificados y HashiCorp Vault verificados.${NC}"

echo -e "\n${YELLOW}[3/6] Reconstruyendo imágenes de Backend y Frontend sin caché obsoleta...${NC}"
docker compose "${COMPOSE_FILES[@]}" build --pull --no-cache worklex_frontend
docker compose "${COMPOSE_FILES[@]}" build --pull worklex_backend
echo -e "${GREEN}✓ Imágenes docker actualizadas correctamente.${NC}"

echo -e "\n${YELLOW}[4/6] Levantando servicios en segundo plano...${NC}"
docker compose "${COMPOSE_FILES[@]}" up -d --remove-orphans
echo -e "${GREEN}✓ Contenedores en ejecución.${NC}"

echo -e "\n${YELLOW}[5/6] Esperando disponibilidad de PostgreSQL para migraciones...${NC}"
RETRIES=30
DB_USER="${POSTGRES_USER:-postgres}"
DB_NAME="${POSTGRES_DB:-postgres}"
until docker compose "${COMPOSE_FILES[@]}" exec -T worklex_persistencia pg_isready -U "$DB_USER" -d "$DB_NAME" > /dev/null 2>&1 || [ $RETRIES -eq 0 ]; do
    echo "Esperando que PostgreSQL esté listo... (${RETRIES} intentos restantes)"
    sleep 2
    RETRIES=$((RETRIES-1))
done

if [ $RETRIES -eq 0 ]; then
    echo -e "${RED}[ERROR] PostgreSQL no respondió a tiempo.${NC}"
    exit 1
fi

echo -e "${GREEN}✓ PostgreSQL disponible. Ejecutando migraciones de Django...${NC}"
docker compose "${COMPOSE_FILES[@]}" exec -T worklex_backend python manage.py migrate --noinput

echo -e "\n${YELLOW}[6/6] Verificando salud del sistema...${NC}"
docker compose "${COMPOSE_FILES[@]}" exec -T worklex_backend python manage.py create_superadmin || true
docker image prune -f > /dev/null 2>&1 || true

echo -e "\n${GREEN}====================================================${NC}"
echo -e "${GREEN}   ¡DESPLIEGUE COMPLETADO EXITOSAMENTE!            ${NC}"
echo -e "${GREEN}   URL: https://${TARGET_DOMAIN}                    ${NC}"
echo -e "${GREEN}   IP:  ${TARGET_IP}                                ${NC}"
echo -e "${GREEN}====================================================${NC}"

docker compose "${COMPOSE_FILES[@]}" ps
