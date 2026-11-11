#!/bin/sh
# O que é: teste do backup automático, rodando o script de verdade dentro do contêiner de backup.
# Onde é usado: "sh infra/backup/teste-backup.sh", com os bancos de desenvolvimento no ar
# (docker compose -f infra/docker-compose.dev.yml up -d). Usa o banco de TESTE e uma chave age gerada na hora.

set -eu
export MSYS_NO_PATHCONV=1 # Git Bash no Windows: não converter /caminhos dos argumentos do docker

PASTA=$(cd "$(dirname "$0")" && { pwd -W 2>/dev/null || pwd; }) # pwd -W: caminho do Windows no Git Bash
IMAGEM=hotel-backup-teste
REDE=sistemagerenciamentohotel_default
DESTINO=hotel-backup-teste-destino
FALHAS=0

ok() { echo "OK   $1"; }
falhou() { echo "FALHA $1"; FALHAS=$((FALHAS + 1)); }

docker build -q -t "$IMAGEM" "$PASTA" >/dev/null
docker volume rm -f "$DESTINO" >/dev/null
docker volume create "$DESTINO" >/dev/null
trap 'docker volume rm -f "$DESTINO" >/dev/null' EXIT

# Chave gerada só para o teste. A pública vai para o backup; a privada só para conferir.
CHAVE=$(docker run --rm "$IMAGEM" age-keygen 2>/dev/null)
PUBLICA=$(printf '%s\n' "$CHAVE" | sed -n 's/^# public key: //p')

# Roda um comando no contêiner de backup, apontando para o banco de teste e o destino de teste.
rodar() {
  docker run --rm --network "$REDE" -v "$DESTINO:/destino" \
    -e PGHOST="${PGHOST_TESTE:-db_teste}" -e PGPORT=5432 -e PGUSER=hotel -e PGPASSWORD=hotel -e PGDATABASE=hotel_teste \
    -e BACKUP_DESTINO=/destino -e BACKUP_CHAVE_PUBLICA="$PUBLICA" -e CHAVE_PRIVADA="$CHAVE" \
    "$IMAGEM" sh -c "$1"
}

# Arquivos antigos no destino: um de 31 dias (deve sumir) e um de 29 dias (deve ficar).
rodar 'touch -d "@$(( $(date +%s) - 31*86400 ))" /destino/hotel-antigo-31d.sql.gz.age;
       touch -d "@$(( $(date +%s) - 29*86400 ))" /destino/hotel-antigo-29d.sql.gz.age'

# 1. Banco fora do ar: falha e não apaga nada.
if PGHOST_TESTE=banco-que-nao-existe rodar '/backup/backup.sh' >/dev/null 2>&1; then
  falhou "banco fora do ar deveria falhar"
else
  ok "banco fora do ar: termina com erro"
fi
if rodar 'test -f /destino/hotel-antigo-31d.sql.gz.age'; then ok "banco fora do ar: antigos continuam lá"; else falhou "banco fora do ar apagou os antigos"; fi

# 2. pg_dump que devolve vazio: falha sem enviar nada.
if rodar 'mkdir -p /falso && printf "#!/bin/sh\nexit 0\n" > /falso/pg_dump && chmod +x /falso/pg_dump &&
          PATH=/falso:$PATH /backup/backup.sh' >/dev/null 2>&1; then
  falhou "dump vazio deveria falhar"
else
  ok "dump vazio: termina com erro"
fi
if [ "$(rodar 'ls /destino | grep -c "^hotel-[0-9]" || true')" = "0" ]; then ok "dump vazio: nada enviado"; else falhou "dump vazio enviou arquivo"; fi

# 2b. pg_dump cortado no meio (sem a linha final): falha sem enviar nada.
if rodar 'mkdir -p /falso && printf "#!/bin/sh\necho \"CREATE TABLE x (id int);\"\n" > /falso/pg_dump && chmod +x /falso/pg_dump &&
          PATH=/falso:$PATH /backup/backup.sh' >/dev/null 2>&1; then
  falhou "dump truncado deveria falhar"
else
  ok "dump truncado: termina com erro"
fi
if [ "$(rodar 'ls /destino | grep -c "^hotel-[0-9]" || true')" = "0" ]; then ok "dump truncado: nada enviado"; else falhou "dump truncado enviou arquivo"; fi

# 2c. Envio falha (destino impossível): termina com erro e não apaga os antigos.
if rodar 'touch /destino/bloqueio && BACKUP_DESTINO=/destino/bloqueio/sub /backup/backup.sh' >/dev/null 2>&1; then
  falhou "envio com falha deveria terminar com erro"
else
  ok "envio com falha: termina com erro"
fi
if rodar 'rm -f /destino/bloqueio && test -f /destino/hotel-antigo-31d.sql.gz.age'; then ok "envio com falha: antigos continuam lá"; else falhou "envio com falha apagou os antigos"; fi

# 3. Backup que deu certo: arquivo criptografado, que abre com a chave privada, e limpeza dos antigos.
if rodar '/backup/backup.sh'; then ok "backup terminou com sucesso"; else falhou "backup falhou"; fi
NOVO=$(rodar 'ls /destino | grep "^hotel-[0-9]\{8\}-[0-9]\{6\}\.sql\.gz\.age$" || true')
if [ -n "$NOVO" ]; then ok "gerou $NOVO"; else falhou "não gerou hotel-AAAAMMDD-HHMMSS.sql.gz.age"; fi
if rodar "grep -q 'CREATE TABLE' /destino/$NOVO"; then falhou "arquivo enviado não está criptografado"; else ok "arquivo enviado não mostra CREATE TABLE"; fi
if rodar "printf '%s\n' \"\$CHAVE_PRIVADA\" > /tmp/chave && age -d -i /tmp/chave /destino/$NOVO | gzip -dc | grep -q 'CREATE TABLE'"; then
  ok "abre com a chave privada e tem o banco"
else
  falhou "não abre com a chave privada"
fi
if rodar 'test -f /destino/hotel-antigo-31d.sql.gz.age'; then falhou "manteve o arquivo de 31 dias"; else ok "removeu o arquivo de 31 dias"; fi
if rodar 'test -f /destino/hotel-antigo-29d.sql.gz.age'; then ok "manteve o arquivo de 29 dias"; else falhou "removeu o arquivo de 29 dias"; fi

# 4. Aviso de sucesso: com BACKUP_AVISO_URL, o backup chama o endereço (um serviço externo alerta se o aviso parar).
if rodar 'printf "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n" | nc -l -p 8099 > /tmp/pedido & sleep 1;
          BACKUP_AVISO_URL=http://127.0.0.1:8099/backup-ok /backup/backup.sh >/dev/null 2>&1 && sleep 1 && grep -q "GET /backup-ok" /tmp/pedido'; then
  ok "chamou o endereço de aviso depois do envio"
else
  falhou "não chamou o endereço de aviso"
fi

# 5. O caminho do cron de verdade: a linha agendada, rodando com ambiente vazio como o cron roda.
CRON=hotel-backup-teste-cron
docker rm -f "$CRON" >/dev/null 2>&1 || true
docker run -d --name "$CRON" --network "$REDE" -v "$DESTINO:/destino" \
  -e PGHOST=db_teste -e PGPORT=5432 -e PGUSER=hotel -e PGPASSWORD=hotel -e PGDATABASE=hotel_teste \
  -e BACKUP_DESTINO=/destino -e BACKUP_CHAVE_PUBLICA="$PUBLICA" "$IMAGEM" >/dev/null
sleep 2
ANTES=$(rodar 'ls /destino | grep -c "^hotel-[0-9]" || true')
sleep 1 # nome do arquivo tem segundos: garante um nome novo
docker exec "$CRON" sh -c 'env -i sh -c "$(crontab -l | cut -d" " -f6-)"' || true
DEPOIS=$(rodar 'ls /destino | grep -c "^hotel-[0-9]" || true')
docker rm -f "$CRON" >/dev/null
if [ "$DEPOIS" -gt "$ANTES" ]; then ok "linha do cron faz o backup sem o ambiente do contêiner"; else falhou "linha do cron não fez backup"; fi

echo
if [ "$FALHAS" -eq 0 ]; then echo "Todas as verificações passaram."; else echo "$FALHAS verificação(ões) falharam."; exit 1; fi
