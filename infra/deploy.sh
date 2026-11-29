#!/bin/sh
# O que é: atualiza o sistema no servidor: baixa o código, constrói, roda as migrations e só então sobe o app.
# Onde é usado: no servidor do cliente, na pasta do projeto: "sh infra/deploy.sh". Veja docs/operacao/deploy.md.
# Se as migrations falharem, termina com erro e o app NÃO é atualizado (a versão anterior continua no ar).

set -eu
cd "$(dirname "$0")/.."

compose() { docker compose -f infra/docker-compose.prod.yml "$@"; }

if [ "${DEPLOY_SEM_PULL:-0}" != "1" ]; then
  echo "== Baixando o código"
  git pull --ff-only
fi

echo "== Construindo as imagens"
compose build

echo "== Subindo o banco"
compose up -d --wait db

echo "== Aplicando as migrations"
if ! compose run --rm --no-deps app node dist-scripts/migrar-cli.cjs; then
  echo "ERRO: as migrations falharam. Nada foi atualizado; o sistema anterior continua como estava." >&2
  exit 1
fi

echo "== Subindo o sistema"
compose up -d --wait # todos os serviços, inclusive o "demo" se COMPOSE_PROFILES=demo
compose ps
echo "Deploy concluído."
