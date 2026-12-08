# Backup e restauração

Este guia explica como o backup funciona, onde fica a chave e como recuperar os dados em um servidor novo.
Os scripts ficam em `infra/backup/` e precisam de `age` e `rclone` instalados no servidor.

## Como o backup funciona

- O `infra/backup/backup.sh` copia a pasta de dados inteira (todos os arquivos `.json`), usando a mesma trava do sistema para nunca pegar uma gravação pela metade.
- Antes de enviar, ele confere que a cópia está completa. Uma cópia vazia ou sem o `hotel.json` não é enviada.
- A cópia é criptografada com a **chave pública** e enviada para o armazenamento externo (`BACKUP_DESTINO`).
- Depois de um envio bem-sucedido, as cópias com mais de 30 dias são apagadas do destino. Se algo falhar, nada antigo é apagado.
- Os arquivos se chamam `hotel-AAAAMMDD-HHMMSS.tar.gz.age`.

Variáveis que o script lê: `DADOS_DIR`, `BACKUP_DESTINO`, `BACKUP_CHAVE_PUBLICA`, `BACKUP_AVISO_URL` (opcional) e, para destinos na nuvem, as `RCLONE_CONFIG_*` do remoto.

## Agendar todo dia às 03:00

Guarde as variáveis num arquivo só seu (por exemplo `~/hotel/backup.env`, com `chmod 600`), uma por linha no formato `export NOME=valor`. Depois, em `crontab -e`:

```
0 3 * * * . $HOME/hotel/backup.env; sh $HOME/hotel/infra/backup/backup.sh >> $HOME/hotel/backup.log 2>&1
```

## Ser avisado se o backup parar

Um backup que falha em silêncio é o pior caso: ninguém percebe até precisar. Configure o aviso de vida:

1. Crie uma conta gratuita em um serviço de monitoramento como o healthchecks.io e crie um "check" diário, com tolerância de algumas horas e o e-mail do responsável.
2. Coloque o endereço do check em `BACKUP_AVISO_URL`.
3. A cada backup bem-sucedido o script chama esse endereço. Se um dia não chamar, o serviço manda um e-mail.

## A chave (leia antes de instalar)

O backup usa um par de chaves do `age`:

- A **chave pública** fica no servidor (`BACKUP_CHAVE_PUBLICA`). Ela só criptografa.
- A **chave privada** abre os backups. Ela **nunca fica no servidor**. Se o servidor for invadido, os backups continuam ilegíveis.

Para gerar o par, em um computador seu (não no servidor), com o `age` instalado:

```bash
age-keygen
```

O comando mostra três linhas. A linha `# public key: age1...` é a chave pública. A linha `AGE-SECRET-KEY-...` é a privada.

Guarde a chave privada **em dois lugares**, por exemplo:
1. no gerenciador de senhas do responsável pelo hotel;
2. em um pendrive guardado em local seguro, fora do hotel.

Sem a chave privada, nenhum backup pode ser restaurado.

## Fazer um backup na hora

```bash
. ~/hotel/backup.env && sh infra/backup/backup.sh
```

## Listar os backups no destino

```bash
. ~/hotel/backup.env && rclone ls "$BACKUP_DESTINO"
```

## Restaurar em um servidor novo

1. Prepare o servidor com o sistema (veja "Produção" no `README.md`), mas ainda **não** o inicie. A pasta `DADOS_DIR` precisa estar vazia.
2. Restaure o backup escolhido (use o nome que apareceu na listagem). A chave privada vai pela entrada padrão, sem ser gravada no disco do servidor. No seu computador, na pasta onde está o arquivo da chave:
   ```bash
   ssh <usuario>@<ip-do-servidor> "cd ~/hotel && . ./backup.env && BACKUP_CHAVE_PRIVADA_ARQUIVO=/dev/stdin sh infra/backup/restaurar.sh hotel-AAAAMMDD-HHMMSS.tar.gz.age" < chave-privada.txt
   ```
   Não copie o arquivo da chave para o servidor com `scp`. O script recusa restaurar se a pasta de dados já tiver arquivos. É tudo ou nada: se der erro, nada fica gravado.
3. Inicie o sistema.
4. Confira os totais e o login:
   ```bash
   DADOS_DIR=/caminho/dos/dados ADMIN_EMAIL=seu-email ADMIN_SENHA=sua-senha npm run conferir:totais -- --de 2026-01-01 --ate 2026-12-31
   ```
   Compare com a mesma conferência feita no servidor antigo, se ele ainda existir, ou com o último fechamento de caixa e os relatórios conhecidos.

## Teste periódico

A cada três meses, restaure o backup mais recente em uma máquina de teste, seguindo os passos acima, e compare os totais. Um backup nunca testado não é um backup confiável.
