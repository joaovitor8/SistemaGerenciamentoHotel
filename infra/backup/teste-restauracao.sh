#!/bin/sh
# O que é: teste de ponta a ponta da restauração: popula um banco, faz backup, destrói o banco,
# restaura em um banco vazio e confere que os totais, a aplicação e o login voltaram iguais.
# Onde é usado: "sh infra/backup/teste-restauracao.sh". Usa só contêineres e volumes próprios (nada do
# desenvolvimento). Constrói a imagem de produção, então a primeira execução demora alguns minutos.

set -eu
export MSYS_NO_PATHCONV=1 # Git Bash no Windows: não converter /caminhos dos argumentos do docker

RAIZ=$(cd "$(dirname "$0")/../.." && { pwd -W 2>/dev/null || pwd; })
APP=hotel-app-restauracao-teste
BACKUP=hotel-backup-restauracao-teste
REDE=hotel-restauracao-teste
DESTINO=hotel-restauracao-teste-destino
SENHA_BANCO=senha-so-do-teste
ADMIN_EMAIL=admin@homologacao.local
ADMIN_SENHA=senha-so-do-teste-123
PERIODO="--de 2020-01-01 --ate 2035-12-31"

limpar() {
  docker rm -f hotel-rt-banco hotel-rt-app >/dev/null 2>&1 || true
  docker volume rm -f hotel-rt-dados "$DESTINO" >/dev/null 2>&1 || true
  docker network rm "$REDE" >/dev/null 2>&1 || true
}
trap limpar EXIT
limpar

echo "Construindo as imagens..."
docker build -q -t "$APP" -f "$RAIZ/infra/Dockerfile" "$RAIZ" >/dev/null
docker build -q -t "$BACKUP" "$RAIZ/infra/backup" >/dev/null
docker network create "$REDE" >/dev/null
docker volume create "$DESTINO" >/dev/null

# Sobe um banco vazio com o volume hotel-rt-dados e espera ficar pronto.
subir_banco() {
  docker run -d --name hotel-rt-banco --network "$REDE" -v hotel-rt-dados:/var/lib/postgresql/data \
    -e POSTGRES_USER=hotel -e POSTGRES_PASSWORD="$SENHA_BANCO" -e POSTGRES_DB=hotel postgres:17 >/dev/null
  until docker exec hotel-rt-banco pg_isready -U hotel -d hotel -q 2>/dev/null; do sleep 1; done
  sleep 2 # o postgres reinicia uma vez depois de criar o banco
  until docker exec hotel-rt-banco pg_isready -U hotel -d hotel -q 2>/dev/null; do sleep 1; done
}

# Roda um script de dist-scripts na imagem de produção, apontando para o banco do teste.
script() {
  docker run --rm --network "$REDE" -e DATABASE_URL="postgres://hotel:$SENHA_BANCO@hotel-rt-banco:5432/hotel" \
    -e ADMIN_NOME="Administrador" -e ADMIN_EMAIL="$ADMIN_EMAIL" -e ADMIN_SENHA="$ADMIN_SENHA" -e HOMOLOGACAO=1 \
    "$APP" node "dist-scripts/$1" ${2:-}
}

# Roda no contêiner de backup, com o banco e o destino do teste.
no_backup() {
  docker run --rm --network "$REDE" -v "$DESTINO:/destino" \
    -e PGHOST=hotel-rt-banco -e PGUSER=hotel -e PGPASSWORD="$SENHA_BANCO" -e PGDATABASE=hotel \
    -e BACKUP_DESTINO=/destino -e BACKUP_CHAVE_PUBLICA="$PUBLICA" -e CHAVE_PRIVADA="$CHAVE" \
    "$BACKUP" sh -c "$1"
}

CHAVE=$(docker run --rm "$BACKUP" age-keygen 2>/dev/null)
PUBLICA=$(printf '%s\n' "$CHAVE" | sed -n 's/^# public key: //p')

echo "Banco original: migrations, instalação e dados de homologação..."
subir_banco
script migrar-cli.cjs >/dev/null
script instalar-cli.cjs >/dev/null
# A imagem é de produção (NODE_ENV=production): sem HOMOLOGACAO=1 o seed tem que recusar.
if docker run --rm --network "$REDE" -e DATABASE_URL="postgres://hotel:$SENHA_BANCO@hotel-rt-banco:5432/hotel" \
  "$APP" node dist-scripts/seed-homologacao.cjs >/dev/null 2>&1; then
  echo "FALHA o seed rodou em produção sem HOMOLOGACAO=1"; exit 1
fi
echo "OK   seed recusa produção sem HOMOLOGACAO=1"
script seed-homologacao.cjs >/dev/null
ANTES=$(script conferir-totais.cjs "$PERIODO")
echo "$ANTES"

echo "Backup..."
no_backup /backup/backup.sh >/dev/null 2>&1
ARQUIVO=$(no_backup 'ls /destino | grep "^hotel-.*\.age$"')

echo "Destruindo o banco e subindo um vazio..."
docker rm -f hotel-rt-banco >/dev/null
docker volume rm hotel-rt-dados >/dev/null
subir_banco

echo "Restaurando $ARQUIVO..."
no_backup "printf '%s\n' \"\$CHAVE_PRIVADA\" > /tmp/chave && BACKUP_CHAVE_PRIVADA_ARQUIVO=/tmp/chave /backup/restaurar.sh $ARQUIVO"
DEPOIS=$(script conferir-totais.cjs "$PERIODO")

FALHAS=0
if [ "$ANTES" = "$DEPOIS" ]; then echo "OK   totais idênticos"; else echo "FALHA totais diferentes:"; echo "$DEPOIS"; FALHAS=1; fi
case "$ANTES" in *"reservas: 0"*) echo "FALHA o seed não criou reservas"; FALHAS=1 ;; esac

# Restaurar de novo por cima tem que ser recusado.
if no_backup "printf '%s\n' \"\$CHAVE_PRIVADA\" > /tmp/chave && BACKUP_CHAVE_PRIVADA_ARQUIVO=/tmp/chave /backup/restaurar.sh $ARQUIVO" >/dev/null 2>&1; then
  echo "FALHA restaurou por cima de um banco com dados"; FALHAS=1
else
  echo "OK   recusa restaurar em banco que não está vazio"
fi

echo "Subindo a aplicação..."
docker run -d --name hotel-rt-app --network "$REDE" \
  -e DATABASE_URL="postgres://hotel:$SENHA_BANCO@hotel-rt-banco:5432/hotel" -e APP_URL=http://localhost "$APP" >/dev/null
SAUDE=""
for _ in $(seq 1 30); do
  SAUDE=$(no_backup 'wget -qO- http://hotel-rt-app:3000/api/saude 2>/dev/null' || true)
  [ -n "$SAUDE" ] && break
  sleep 1
done
case "$SAUDE" in *'"ok":true'*) echo "OK   /api/saude responde $SAUDE" ;; *) echo "FALHA /api/saude: '$SAUDE'"; FALHAS=1 ;; esac
case "$DEPOIS" in *"login do administrador: ok"*) echo "OK   login do administrador funciona" ;; *) echo "FALHA login do administrador"; FALHAS=1 ;; esac

echo
if [ "$FALHAS" -eq 0 ]; then echo "Restauração testada: tudo igual."; else exit 1; fi
