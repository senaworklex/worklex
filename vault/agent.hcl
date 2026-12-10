# Vault Agent configuration for WorkLex SENA
# Autentica vía AppRole contra worklex_vault y renderiza secretos en volúmenes tmpfs (RAM).

pid_file = "/tmp/vault-agent.pid"

vault {
  address = "http://worklex_vault:8200"
  retry {
    num_retries = 10
  }
}

auto_auth {
  method "approle" {
    mount_path = "auth/approle"
    config = {
      role_id_file_path                   = "/vault/approle/role_id"
      secret_id_file_path                 = "/vault/approle/secret_id"
      remove_secret_id_file_after_reading = false
    }
  }
}

template_config {
  exit_on_retry_failure = false
}

template {
  source      = "/vault/templates/postgres_password.tmpl"
  destination = "/run/secrets/db/postgres_password"
  perms       = "0444"
}

template {
  source      = "/vault/templates/minio_root_password.tmpl"
  destination = "/run/secrets/minio/minio_root_password"
  perms       = "0444"
}

template {
  source      = "/vault/templates/keycloak.env.tmpl"
  destination = "/run/secrets/auth/keycloak.env"
  perms       = "0444"
}

template {
  source      = "/vault/templates/backend.env.tmpl"
  destination = "/run/secrets/backend/backend.env"
  perms       = "0444"
}
