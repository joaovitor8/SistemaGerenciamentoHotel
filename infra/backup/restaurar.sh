#!/bin/sh
# O que é: baixa um backup, descriptografa e restaura em um banco VAZIO.
# Onde é usado: procedimento de docs/operacao/restauracao.md e infra/backup/teste-restauracao.sh.
#   restaurar.sh hotel-AAAAMMDD-HHMMSS.sql.gz.age   (nome no destino, ou caminho de um arquivo local)
# Variáveis: PGHOST, PGUSER, PGPASSWORD, PGDATABASE, BACKUP_DESTINO e BACKUP_CHAVE_PRIVADA_ARQUIVO
# (arquivo com a chave privada age, trazido só na hora da restauração; nunca fica no servidor).

set -eu
set -o pipefail

arquivo="${1:?uso: restaurar.sh <hotel-AAAAMMDD-HHMMSS.sql.gz.age>}"
: "${BACKUP_CHAVE_PRIVADA_ARQUIVO:?defina BACKUP_CHAVE_PRIVADA_ARQUIVO}"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

if [ -f "$arquivo" ]; then
  cp "$arquivo" "$tmp/backup.age"
else
  : "${BACKUP_DESTINO:?defina BACKUP_DESTINO}"
  rclone copyto "$BACKUP_DESTINO/$arquivo" "$tmp/backup.age"
fi

age -d -i "$BACKUP_CHAVE_PRIVADA_ARQUIVO" -o "$tmp/backup.sql.gz" "$tmp/backup.age"
gzip -t "$tmp/backup.sql.gz"
if ! gzip -dc "$tmp/backup.sql.gz" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
  echo "ERRO: o backup está incompleto. Nada foi restaurado." >&2
  exit 1
fi

# Nunca restaura por cima de dados: o banco precisa estar vazio.
tabelas=$(psql -tAc "select count(*) from information_schema.tables where table_schema in ('public', 'drizzle')")
if [ "$tabelas" -ne 0 ]; then
  echo "ERRO: o banco $PGDATABASE não está vazio ($tabelas tabelas). Use um banco novo." >&2
  exit 1
fi

# Tudo ou nada: se uma linha falhar, nada fica gravado.
gzip -dc "$tmp/backup.sql.gz" | psql -q -v ON_ERROR_STOP=1 --single-transaction > /dev/null
echo "Restaurado: $arquivo"
