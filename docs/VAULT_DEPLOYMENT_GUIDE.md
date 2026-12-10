# Guía de Despliegue y Gestión de Secretos con HashiCorp Vault (WorkLex SENA)

**Dominio oficial:** `https://worklex.cloudsenactpi.net`  
**IP oficial del servidor:** `172.10.1.34`

---

## 1. Arquitectura de Secretos (Zero Plaintext in `.env`)

El archivo `.env` contiene **únicamente parámetros no sensibles** (`DOMAIN_NAME`, `SERVER_IP`, puertos, nombres de usuario y banderas de entorno). Todas las credenciales sensibles residen cifradas en **HashiCorp Vault** (KV v2 bajo `secret/worklex/*`) y se inyectan en tiempo de arranque en volúmenes `tmpfs` (solo RAM, nunca en disco), segmentados por principio de mínimo privilegio:

| Ruta en Vault (`secret/worklex/*`) | Claves gestionadas | Consumidores |
| :--- | :--- | :--- |
| `secret/worklex/app` | `DJANGO_SECRET_KEY`, `JWT_SECRET_KEY`, `SUPERADMIN_PASSWORD` | `worklex_backend` |
| `secret/worklex/db` | `POSTGRES_PASSWORD`, `DB_PASSWORD`, `KC_DB_PASSWORD` | `worklex_persistencia`, `worklex_backend` |
| `secret/worklex/minio` | `MINIO_ROOT_PASSWORD`, `MINIO_SECRET_KEY` | `worklex_backend` (cliente S3 `boto3` contra SeaweedFS `worklex_minio`) |
| `secret/worklex/auth` | `KEYCLOAK_PASSWORD`, `KC_DB_PASSWORD` | `keycloak` (`worklex_auth`) |
| `secret/worklex/integrations` | `RESEND_API_KEY`, `BREVO_API_KEY`, `SENDGRID_API_KEY`, `ELEVENLABS_API_KEY`, `EMAIL_HOST_PASSWORD` | `worklex_backend` |

- **Aislamiento de volúmenes RAM (`tmpfs`):**
  - `worklex_persistencia` solo monta `vault_secrets_db` (`postgres_password`).
  - `worklex_minio` y `worklex_minio_provision` solo montan `vault_secrets_minio` (`minio_root_password`).
  - `keycloak` solo monta `vault_secrets_auth` (`keycloak.env`).
  - `worklex_backend` lee `/run/secrets/backend.env` (RAM) y/o consulta directamente la API HTTP de Vault vía `backend/config/vault_secrets.py`.
- **Seguridad de red:** Vault (`8200`), PostgreSQL (`5432`), MinIO (`9000/9001`), Backend (`8000`), Frontend (`5173`) y Keycloak (`8080`) se exponen únicamente en `127.0.0.1` en el host. Solo `worklex_proxy` escucha públicamente en `80` y `443`.

---

## 2. Inicialización Reproducible y Despliegue en Producción

### Paso 1: Preparar `.env` (sin secretos)
```bash
cp .env.example .env
```
Verifica que `.env` mantenga:
- `DOMAIN_NAME=worklex.cloudsenactpi.net`
- `DOMAIN_OR_IP=worklex.cloudsenactpi.net`
- `SERVER_IP=172.10.1.34`
- `PUBLIC_IP=172.10.1.34`
- `VAULT_ENABLED=true`
- `VAULT_REQUIRED=true`

### Paso 2: Inicializar Vault, cargar secretos y levantar todos los compose
Puedes pasar las API keys externas por variables de sesión (sin guardarlas en disco) y dejar que `vault-init.sh` genere contraseñas criptográficamente seguras para DB, MinIO, Django, JWT y Keycloak:

```bash
chmod +x scripts/vault-init.sh deploy.sh

RESEND_API_KEY="re_NUEVA_CLAVE_ROTADA" \
BREVO_API_KEY="xkeysib-..." \
SENDGRID_API_KEY="" \
ELEVENLABS_API_KEY="" \
EMAIL_HOST_PASSWORD="tu_smtp_password" \
./scripts/vault-init.sh --up
```

Si prefieres ejecutarlo en dos pasos explícitos:
```bash
# 1. Inicializar Vault, configurar AppRole y cargar secretos
./scripts/vault-init.sh

# 2. Construir sin caché previa y levantar todos los archivos compose
docker compose \
  -f docker-compose.yml \
  -f docker-compose.db.yml \
  -f docker-compose.media.yml \
  -f docker-compose.proxy.yml \
  -f docker-compose.vault.yml \
  -f docker-compose.firewall.yml \
  -f docker-compose.auth.yml \
  up -d --build
```

> **Con perfiles opcionales (Keycloak, CrowdSec, Certbot SSL):**
> ```bash
> docker compose --profile auth --profile firewall --profile ssl \
>   -f docker-compose.yml -f docker-compose.db.yml -f docker-compose.media.yml \
>   -f docker-compose.proxy.yml -f docker-compose.vault.yml \
>   -f docker-compose.firewall.yml -f docker-compose.auth.yml \
>   up -d --build
> ```

### Paso 3: Emitir certificado SSL Let's Encrypt para `worklex.cloudsenactpi.net` (primera vez)
```bash
docker compose run --rm worklex_certbot certonly --webroot \
  -w /var/www/certbot \
  -d worklex.cloudsenactpi.net \
  --email admin@worklex.cloudsenactpi.net \
  --agree-tos --no-eff-email

docker compose exec worklex_proxy nginx -s reload
```

### Paso 4: Después de un reinicio del VPS (Unseal de Vault)
Al reiniciar el servidor físico/VPS, Vault inicia sellado por seguridad. Desbloquéalo con:
```bash
./scripts/vault-init.sh --unseal-only
```

---

## 3. Rotación de API Keys o Contraseñas en Vault

> **ALERTA DE SEGURIDAD:** La antigua clave de Resend que estuvo expuesta en `docker-compose.yml` debe revocarse inmediatamente en el panel de Resend y sustituirse en Vault:

```bash
export VAULT_TOKEN="<tu_token_administrativo>"
docker exec -e VAULT_ADDR="http://127.0.0.1:8200" -e VAULT_TOKEN="$VAULT_TOKEN" worklex_vault \
  vault kv patch secret/worklex/integrations RESEND_API_KEY="re_NUEVA_CLAVE_SEGURA"

# Reiniciar backend para cargar la clave rotada desde RAM/Vault
docker compose restart worklex_backend
```

---

## 4. Fallback Controlado para Desarrollo Local (sin Vault)

Solo en estaciones de trabajo locales donde no se desee inicializar Vault:
1. Establece en `.env` (o entorno local):
   ```dotenv
   DEBUG=True
   VAULT_ENABLED=false
   VAULT_REQUIRED=false
   ```
2. Crea un archivo `.env.local` (ignorado por Git) con credenciales temporales de desarrollo (`POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`, `MINIO_SECRET_KEY`, `SUPERADMIN_PASSWORD`).
3. En producción (`DEBUG=False`, `VAULT_ENABLED=true`, `VAULT_REQUIRED=true`), el backend y los contenedores de infraestructura fallan inmediatamente si Vault no está operativo y desbloqueado.
