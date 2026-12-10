# Política de mínimo privilegio para WorkLex Vault Agent (solo lectura KV v2)
path "secret/data/worklex/*" {
  capabilities = ["read"]
}

path "secret/metadata/worklex/*" {
  capabilities = ["read", "list"]
}
