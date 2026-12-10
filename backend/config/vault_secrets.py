"""
Gestor centralizado de secretos en tiempo de arranque para WorkLex SENA (HashiCorp Vault).

Orden de resolución de secretos:
1. Archivo efímero en RAM renderizado por HashiCorp Vault Agent (/run/secrets/backend.env).
2. Consulta directa a la API HTTP KV v2 de HashiCorp Vault (AppRole o Token).
3. Fallback controlado a variables de entorno locales ÚNICAMENTE cuando
   VAULT_ENABLED=false (desarrollo local sin Vault).

Regla de seguridad: NUNCA se registran valores de secretos en stdout, stderr ni logs.
"""

from __future__ import annotations

import json
import logging
import os
import secrets as py_secrets
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict, Optional

logger = logging.getLogger(__name__)

_LOADED_SECRETS: Dict[str, str] = {}
_INITIALIZED: bool = False
_SECRET_SOURCE: str = "uninitialized"

VAULT_SUBPATHS = ("app", "db", "minio", "integrations")

REQUIRED_PRODUCTION_SECRETS = (
    "DJANGO_SECRET_KEY",
    "POSTGRES_PASSWORD",
    "MINIO_SECRET_KEY",
)


def _is_truthy(value: Optional[str], default: bool = False) -> bool:
    if value is None or str(value).strip() == "":
        return default
    return str(value).strip().lower() in ("1", "true", "yes", "on")


def _read_trimmed_file(path_str: Optional[str]) -> str:
    if not path_str:
        return ""
    p = Path(path_str)
    if not p.is_file():
        return ""
    try:
        return p.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


_EMPTY_PLACEHOLDERS = {"", "<no value>", "<nil>", "null", "none"}


def _clean_secret_value(raw: Optional[str]) -> str:
    if raw is None:
        return ""
    val = str(raw).strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        val = val[1:-1].strip()
    if val.lower() in _EMPTY_PLACEHOLDERS:
        return ""
    return val


def _parse_kv_env_file(path_str: str) -> Dict[str, str]:
    parsed: Dict[str, str] = {}
    p = Path(path_str)
    if not p.is_file():
        return parsed
    try:
        for raw_line in p.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            cleaned = _clean_secret_value(val)
            if key and cleaned:
                parsed[key] = cleaned
    except OSError as exc:
        logger.warning("[VaultSecrets] No se pudo leer el archivo de secretos en RAM: %s", exc)
    return parsed


def _vault_http_json(
    url: str,
    method: str = "GET",
    token: Optional[str] = None,
    payload: Optional[dict] = None,
    timeout: int = 5,
) -> dict:
    headers = {"Accept": "application/json"}
    data = None
    if token:
        headers["X-Vault-Token"] = token
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _authenticate_vault_api(vault_addr: str) -> Optional[str]:
    token = (
        os.environ.get("VAULT_TOKEN", "").strip()
        or _read_trimmed_file(os.environ.get("VAULT_TOKEN_FILE"))
    )
    if token:
        return token

    role_id = (
        os.environ.get("VAULT_ROLE_ID", "").strip()
        or _read_trimmed_file(os.environ.get("VAULT_ROLE_ID_FILE", "/vault/approle/role_id"))
    )
    secret_id = (
        os.environ.get("VAULT_SECRET_ID", "").strip()
        or _read_trimmed_file(os.environ.get("VAULT_SECRET_ID_FILE", "/vault/approle/secret_id"))
    )
    if not (role_id and secret_id):
        return None

    login_url = f"{vault_addr.rstrip('/')}/v1/auth/approle/login"
    try:
        resp = _vault_http_json(
            login_url,
            method="POST",
            payload={"role_id": role_id, "secret_id": secret_id},
        )
        return resp.get("auth", {}).get("client_token")
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        logger.warning("[VaultSecrets] Error autenticando con Vault AppRole: %s", exc)
        return None


def _load_from_vault_api() -> Dict[str, str]:
    vault_addr = os.environ.get("VAULT_ADDR", "http://worklex_vault:8200").strip()
    mount = os.environ.get("VAULT_MOUNT_POINT", "secret").strip().strip("/")
    prefix = os.environ.get("VAULT_SECRET_PREFIX", "worklex").strip().strip("/")

    token = _authenticate_vault_api(vault_addr)
    if not token:
        return {}

    collected: Dict[str, str] = {}
    for subpath in VAULT_SUBPATHS:
        url = f"{vault_addr.rstrip('/')}/v1/{mount}/data/{prefix}/{subpath}"
        try:
            body = _vault_http_json(url, method="GET", token=token)
            kv = body.get("data", {}).get("data", {})
            if isinstance(kv, dict):
                for k, v in kv.items():
                    cleaned = _clean_secret_value(None if v is None else str(v))
                    if cleaned:
                        collected[str(k)] = cleaned
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                logger.warning("[VaultSecrets] HTTP %s leyendo ruta '%s/%s' en Vault.", exc.code, prefix, subpath)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            logger.warning("[VaultSecrets] Error de red leyendo ruta '%s/%s' en Vault: %s", prefix, subpath, exc)
    return collected


def load_vault_secrets(force_reload: bool = False) -> Dict[str, str]:
    """
    Carga los secretos desde HashiCorp Vault (o fallback de desarrollo local)
    y sincroniza las claves en memoria para Django.
    """
    global _LOADED_SECRETS, _INITIALIZED, _SECRET_SOURCE

    if _INITIALIZED and not force_reload:
        return _LOADED_SECRETS

    vault_enabled = _is_truthy(os.environ.get("VAULT_ENABLED"), default=True)
    debug_mode = _is_truthy(os.environ.get("DEBUG"), default=False)
    vault_required = _is_truthy(
        os.environ.get("VAULT_REQUIRED"),
        default=(vault_enabled and not debug_mode),
    )

    loaded: Dict[str, str] = {}
    sources: list[str] = []

    if vault_enabled:
        ram_file = os.environ.get("VAULT_SECRETS_FILE", "/run/secrets/backend.env")
        ram_secrets = _parse_kv_env_file(ram_file)
        if ram_secrets:
            loaded.update(ram_secrets)
            sources.append("vault-agent-ram")

        # Si faltan claves o se configuró AppRole/Token directo, complementar desde la API HTTP de Vault
        missing_required = [k for k in REQUIRED_PRODUCTION_SECRETS if not loaded.get(k)]
        if missing_required or not loaded:
            api_secrets = _load_from_vault_api()
            if api_secrets:
                loaded.update(api_secrets)
                sources.append("vault-http-api")

        # Normalizar alias internos equivalentes
        if loaded.get("POSTGRES_PASSWORD") and not loaded.get("DB_PASSWORD"):
            loaded["DB_PASSWORD"] = loaded["POSTGRES_PASSWORD"]
        if loaded.get("MINIO_ROOT_PASSWORD") and not loaded.get("MINIO_SECRET_KEY"):
            loaded["MINIO_SECRET_KEY"] = loaded["MINIO_ROOT_PASSWORD"]
        if loaded.get("MINIO_SECRET_KEY") and not loaded.get("MINIO_ROOT_PASSWORD"):
            loaded["MINIO_ROOT_PASSWORD"] = loaded["MINIO_SECRET_KEY"]

        # Exportar al entorno del proceso solo valores reales (nunca sobrescribir con vacíos)
        for key, value in loaded.items():
            cleaned = _clean_secret_value(value)
            if cleaned:
                os.environ[key] = cleaned

        _SECRET_SOURCE = "+".join(sources) if sources else "vault-unavailable"

        still_missing = [
            k for k in REQUIRED_PRODUCTION_SECRETS
            if not (loaded.get(k) or os.environ.get(k))
        ]
        if still_missing and vault_required:
            raise RuntimeError(
                "[SECURITY ERROR] HashiCorp Vault es obligatorio (VAULT_ENABLED=true, VAULT_REQUIRED=true) "
                f"pero faltan los secretos requeridos: {', '.join(still_missing)}. "
                "Inicializa y desbloquea Vault ejecutando ./scripts/vault-init.sh antes de iniciar el backend."
            )

        if loaded:
            logger.info(
                "[VaultSecrets] %d claves de secretos cargadas de forma segura desde %s.",
                len(loaded),
                _SECRET_SOURCE,
            )
    else:
        _SECRET_SOURCE = "local-dev-env-fallback"
        logger.warning(
            "[VaultSecrets] [DEV FALLBACK] VAULT_ENABLED=false. "
            "Usando variables de entorno locales (prohibido en producción)."
        )

    _LOADED_SECRETS = loaded
    _INITIALIZED = True
    return _LOADED_SECRETS


def get_secret(
    key: str,
    *fallback_keys: str,
    default: str = "",
    required: bool = False,
    ephemeral_dev_fallback: bool = False,
) -> str:
    """
    Obtiene un secreto desde Vault (prioridad) o entorno local en modo desarrollo.
    Nunca imprime ni filtra el valor del secreto.
    """
    load_vault_secrets()

    for candidate in (key, *fallback_keys):
        val = _clean_secret_value(_LOADED_SECRETS.get(candidate))
        if val:
            return val
        env_val = _clean_secret_value(os.environ.get(candidate))
        if env_val:
            return env_val

    debug_mode = _is_truthy(os.environ.get("DEBUG"), default=False)
    vault_enabled = _is_truthy(os.environ.get("VAULT_ENABLED"), default=True)

    if ephemeral_dev_fallback and (not vault_enabled or debug_mode):
        generated = py_secrets.token_urlsafe(48)
        _LOADED_SECRETS[key] = generated
        return generated

    if required:
        raise RuntimeError(
            f"[SECURITY ERROR] Secreto requerido '{key}' no encontrado en HashiCorp Vault ni en el entorno."
        )

    return default


def get_secret_source() -> str:
    load_vault_secrets()
    return _SECRET_SOURCE
