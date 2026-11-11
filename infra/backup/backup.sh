#!/bin/sh
# O que é: faz o backup do banco, confere, criptografa, envia para fora do servidor e apaga os com mais de 30 dias.
# Onde é usado: agendado pelo contêiner de backup (agendar.sh); pode ser rodado à mão:
#   docker compose -f infra/docker-compose.prod.yml exec backup /backup/backup.sh
# Variáveis: PGHOST, PGUSER, PGPASSWORD, PGDATABASE (do banco), BACKUP_DESTINO (remoto do rclone), BACKUP_AVISO_URL (opcional),
# BACKUP_CHAVE_PUBLICA (age) e, para destinos na nuvem, RCLONE_CONFIG_*.
# Qualquer falha encerra com erro ANTES de apagar backups antigos.

set -eu
set -o pipefail

: "${BACKUP_DESTINO:?defina BACKUP_DESTINO}"
: "${BACKUP_CHAVE_PUBLICA:?defina BACKUP_CHAVE_PUBLICA}"
DIAS="${BACKUP_DIAS:-30}"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
nome="hotel-$(date +%Y%m%d-%H%M%S).sql.gz"

echo "$(date '+%F %T') iniciando backup $nome"
pg_dump --no-owner --no-privileges | gzip > "$tmp/$nome"

# Confere antes de enviar: gzip íntegro e dump completo (o pg_dump escreve esta linha no fim).
gzip -t "$tmp/$nome"
if ! gzip -dc "$tmp/$nome" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
  echo "ERRO: o dump está vazio ou incompleto. Nada foi enviado." >&2
  exit 1
fi

age -r "$BACKUP_CHAVE_PUBLICA" -o "$tmp/$nome.age" "$tmp/$nome"
rclone copyto "$tmp/$nome.age" "$BACKUP_DESTINO/$nome.age"

# Só chega aqui se o envio deu certo.
rclone delete "$BACKUP_DESTINO" --min-age "${DIAS}d" --include "hotel-*.sql.gz.age"
echo "$(date '+%F %T') backup enviado: $nome.age"

# Aviso de vida (opcional): um serviço como healthchecks.io alerta por e-mail se este aviso parar de chegar.
if [ -n "${BACKUP_AVISO_URL:-}" ]; then
  wget -q -T 15 -O /dev/null "$BACKUP_AVISO_URL" || echo "AVISO: não consegui chamar BACKUP_AVISO_URL." >&2
fi
