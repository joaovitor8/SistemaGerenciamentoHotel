# Backup e restauração

Este guia explica como o backup funciona, onde fica a chave e como recuperar o sistema em um servidor novo.

## Como o backup funciona

- Todo dia às 03:00 (horário de Brasília), o serviço `backup` copia o banco inteiro.
- Antes de enviar, ele confere que a cópia está completa. Uma cópia vazia ou cortada não é enviada.
- A cópia é criptografada com a **chave pública** e enviada para o armazenamento externo (`BACKUP_DESTINO`).
- Depois de um envio bem-sucedido, as cópias com mais de 30 dias são apagadas do destino. Se algo falhar, nada antigo é apagado.
- Os arquivos se chamam `hotel-AAAAMMDD-HHMMSS.sql.gz.age`.
- Para ver o resultado da última noite: `docker compose -f infra/docker-compose.prod.yml logs backup`.

## Ser avisado se o backup parar

Um backup que falha em silêncio é o pior caso: ninguém percebe até precisar. Configure o aviso de vida:

1. Crie uma conta gratuita em um serviço de monitoramento como o healthchecks.io e crie um "check" diário, com tolerância de algumas horas e o e-mail do responsável.
2. Copie o endereço do check para `BACKUP_AVISO_URL` no `infra/.env` e rode `sh infra/deploy.sh`.
3. A cada backup bem-sucedido o sistema chama esse endereço. Se um dia não chamar, o serviço manda um e-mail.

## A chave (leia antes de instalar)

O backup usa um par de chaves do `age`:

- A **chave pública** fica no `.env` do servidor (`BACKUP_CHAVE_PUBLICA`). Ela só criptografa.
- A **chave privada** abre os backups. Ela **nunca fica no servidor**. Se o servidor for invadido, os backups continuam ilegíveis.

Para gerar o par, em um computador seu (não no servidor):

```bash
docker run --rm -it alpine sh -c "apk add -q age && age-keygen"
```

O comando mostra três linhas. A linha `# public key: age1...` é a chave pública. A linha `AGE-SECRET-KEY-...` é a privada.

Guarde a chave privada **em dois lugares**, por exemplo:
1. no gerenciador de senhas do responsável pelo hotel;
2. em um pendrive guardado em local seguro, fora do hotel.

Sem a chave privada, nenhum backup pode ser restaurado.

## Fazer um backup na hora

```bash
docker compose -f infra/docker-compose.prod.yml exec backup /backup/backup.sh
```

## Listar os backups no destino

```bash
docker compose -f infra/docker-compose.prod.yml exec backup sh -c 'rclone ls "$BACKUP_DESTINO"'
```

## Restaurar em um servidor novo

1. Prepare o servidor seguindo `docs/operacao/deploy.md`, com o mesmo `.env` do servidor antigo. Ainda **não** rode `deploy.sh`.
2. Suba só o banco e o serviço de backup:
   ```bash
   docker compose -f infra/docker-compose.prod.yml up -d db backup
   ```
3. Envie a chave privada **do seu computador direto para dentro do contêiner**, sem gravar no disco do servidor. No seu computador, na pasta onde está o arquivo da chave:
   ```bash
   ssh hotel@<ip-do-servidor> "cd ~/hotel && docker compose -f infra/docker-compose.prod.yml exec -T backup sh -c 'umask 077; cat > /tmp/chave'" < chave-privada.txt
   ```
   Não copie o arquivo da chave para o servidor com `scp`.
4. Restaure o backup escolhido (use o nome que apareceu na listagem):
   ```bash
   docker compose -f infra/docker-compose.prod.yml exec -e BACKUP_CHAVE_PRIVADA_ARQUIVO=/tmp/chave backup /backup/restaurar.sh hotel-AAAAMMDD-HHMMSS.sql.gz.age
   ```
   O script recusa restaurar se o banco já tiver dados. É tudo ou nada: se der erro, nada fica gravado.
5. Apague a chave de dentro do contêiner:
   ```bash
   docker compose -f infra/docker-compose.prod.yml exec backup rm -f /tmp/chave
   ```
6. Suba o resto do sistema com `sh infra/deploy.sh`.
7. Confira os totais e o login:
   ```bash
   docker compose -f infra/docker-compose.prod.yml run --rm -e ADMIN_EMAIL=seu-email -e ADMIN_SENHA=sua-senha app node dist-scripts/conferir-totais.cjs --de 2026-01-01 --ate 2026-12-31
   ```
   Compare com a mesma conferência feita no servidor antigo, se ele ainda existir, ou com o último fechamento de caixa e os relatórios conhecidos.

## Teste periódico

A cada três meses, restaure o backup mais recente em uma máquina de teste, seguindo os passos acima, e compare os totais. Um backup nunca testado não é um backup confiável.

O teste automático deste procedimento fica em `infra/backup/teste-restauracao.sh`. Ele roda em qualquer computador com Docker, sem usar dados ou chaves reais.
