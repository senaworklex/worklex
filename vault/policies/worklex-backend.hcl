# Política de mínimo privilegio para WorkLex Backend Django (solo lectura KV v2)
path "secret/data/worklex/app" {
  capabilities = ["read"]
}

path "secret/data/worklex/db" {
  capabilities = ["read"]
}

path "secret/data/worklex/minio" {
  capabilities = ["read"]
}

path "secret/data/worklex/integrations" {
  capabilities = ["read"]
}
