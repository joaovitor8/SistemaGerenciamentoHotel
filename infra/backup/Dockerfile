# O que é: o contêiner de backup: pg_dump, criptografia com age e envio com rclone, agendado às 03:00.
# Onde é usado: serviço "backup" em infra/docker-compose.prod.yml e infra/backup/teste-*.sh.

FROM postgres:17-alpine

RUN apk add --no-cache age rclone tzdata
ENV TZ=America/Sao_Paulo

COPY backup.sh restaurar.sh agendar.sh /backup/
RUN chmod +x /backup/*.sh

# Sem o entrypoint do postgres: este contêiner não roda banco, só os scripts.
ENTRYPOINT []
CMD ["/backup/agendar.sh"]
