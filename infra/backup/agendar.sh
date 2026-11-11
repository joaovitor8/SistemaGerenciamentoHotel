#!/bin/sh
# O que é: agenda o backup diário às 03:00 (horário de Brasília) e fica rodando.
# Onde é usado: comando padrão do contêiner de backup (infra/backup/Dockerfile).

set -eu

# O cron começa com ambiente vazio: guarda as variáveis do contêiner para o backup ler.
export -p > /backup/ambiente
chmod 600 /backup/ambiente

# A saída vai para o log do contêiner (docker compose logs backup).
echo "0 3 * * * . /backup/ambiente; /backup/backup.sh > /proc/1/fd/1 2>&1" | crontab -
echo "Backup agendado para 03:00 ($TZ)."
exec crond -f -l 8
