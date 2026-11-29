# Colocar o sistema no ar

Guia para preparar o servidor e publicar o sistema. Siga na ordem.

## O que é preciso ter

- **Domínio**, por exemplo `sistema.seuhotel.com.br`, com acesso ao painel de DNS.
- **Servidor (VPS) no Brasil**, com Ubuntu 24.04 LTS, 2 vCPU, 4 GB de memória e 40 GB de disco.
- **Armazenamento externo para os backups**, compatível com S3 (outra empresa, fora do servidor).

## 1. Preparar o servidor

Tudo como `root` ou com `sudo`, no primeiro acesso.

1. Crie um usuário para o dia a dia e libere o `sudo`:
   ```bash
   adduser hotel && usermod -aG sudo hotel
   ```
2. **Acesso só por chave SSH.** No seu computador, `ssh-copy-id hotel@<ip-do-servidor>`. Teste entrar com a chave e, só então, em `/etc/ssh/sshd_config`, deixe `PasswordAuthentication no` e `PermitRootLogin no`, e rode `systemctl restart ssh`.
3. **Firewall** só com as portas 22, 80 e 443:
   ```bash
   ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
   ```
4. **Atualizações automáticas de segurança:**
   ```bash
   apt update && apt install -y unattended-upgrades && dpkg-reconfigure -plow unattended-upgrades
   ```
5. **Fuso horário de Brasília** (para os logs):
   ```bash
   timedatectl set-timezone America/Sao_Paulo
   ```
6. **Docker** (pelo instalador oficial) e início automático:
   ```bash
   curl -fsSL https://get.docker.com | sh
   systemctl enable --now docker
   usermod -aG docker hotel
   ```
   Saia e entre de novo como `hotel` para o grupo valer.

## 2. Apontar o domínio

No painel de DNS do domínio, crie um registro **A** com o nome escolhido (por exemplo `sistema`) apontando para o IP do servidor. Espere alguns minutos e confira com `ping sistema.seuhotel.com.br`.

O certificado HTTPS é obtido sozinho pelo Caddy na primeira subida, desde que o DNS já aponte para o servidor e as portas 80 e 443 estejam abertas.

## 3. Baixar o sistema e preencher o `.env`

```bash
git clone <endereço-do-repositório> ~/hotel && cd ~/hotel
cp infra/.env.prod.example infra/.env
chmod 600 infra/.env
nano infra/.env
```

Preencha:

| Variável | O que colocar |
|---|---|
| `DOMINIO` | o domínio do passo 2, sem `https://` |
| `POSTGRES_PASSWORD` | uma senha longa e aleatória (por exemplo, `openssl rand -base64 32`) |
| `BACKUP_CHAVE_PUBLICA` | a chave pública gerada conforme `docs/operacao/restauracao.md` |
| `BACKUP_DESTINO` e `RCLONE_CONFIG_*` | os dados do armazenamento externo do cliente |

O `.env` tem segredos: nunca envie para o Git nem por mensagem.

## 4. Publicar

```bash
sh infra/deploy.sh
```

O script baixa o código, constrói as imagens, sobe o banco, aplica as migrations e só então sobe o sistema. Se as migrations falharem, ele para com erro e nada é trocado.

Na primeira vez, crie os perfis e o administrador:

```bash
docker compose -f infra/docker-compose.prod.yml run --rm -e ADMIN_NOME="Nome" -e ADMIN_EMAIL="email" -e ADMIN_SENHA="senha-forte" app node dist-scripts/instalar-cli.cjs
```

## 5. Conferir

1. `curl https://<dominio>/api/saude` responde `{"ok":true}`.
2. Entre no sistema com o administrador.
3. Reinicie o servidor (`sudo reboot`). Depois de alguns minutos, o passo 1 deve responder de novo sem fazer nada.
4. No dia seguinte, confira que o backup das 03:00 chegou ao destino (veja `docs/operacao/restauracao.md`).
5. Teste a restauração de um backup real em outra máquina, como descrito em `docs/operacao/restauracao.md`.

## Demonstração pública (portfólio)

Para deixar o sistema no ar como vitrine, com a página de apresentação e acesso sem senha:

1. No `infra/.env`, preencha:
   ```
   DEMO=1
   COMPOSE_PROFILES=demo
   CONTATO_WHATSAPP=5548999998888
   CONTATO_EMAIL=seu-email@exemplo.com
   ```
   O WhatsApp vai só com números: DDI 55, DDD e o número.
2. Rode `sh infra/deploy.sh`. Ele também sobe o serviço `demo`, que recria os dados fictícios todo dia às 04:00.
3. Crie o administrador (passo 4) e os dados pela primeira vez:
   ```bash
   docker compose -f infra/docker-compose.prod.yml run --rm -e DEMO=1 app node dist-scripts/resetar-demo.cjs
   ```
4. Abra o domínio sem estar logado: aparece a apresentação. Em "Testar agora", o login mostra os botões "Entrar como ...".

Os visitantes podem mexer em tudo; na madrugada seguinte os dados voltam ao original. O seu administrador e a senha dele nunca são apagados. As contas de demonstração não podem trocar de senha.

Para tirar o modo demonstração (por exemplo, para usar com um hotel de verdade), limpe `DEMO` e `COMPOSE_PROFILES` no `.env` e pare o serviço, que o Docker não para sozinho:

```bash
docker compose -f infra/docker-compose.prod.yml rm -sf demo
```

Mesmo que ele continue rodando, a recriação só apaga um banco criado pelos dados de demonstração.

## Atualizar o sistema depois

Na pasta do projeto, rode de novo `sh infra/deploy.sh`.

## Homologação

Para a homologação com o cliente, depois do passo 4, preencha com dados fictícios:

```bash
docker compose -f infra/docker-compose.prod.yml run --rm -e HOMOLOGACAO=1 app node dist-scripts/seed-homologacao.cjs
```

Antes de entrar em produção de verdade, apague esses dados. Isto apaga **todo** o banco (os certificados HTTPS ficam):

```bash
docker compose -f infra/docker-compose.prod.yml down
docker volume rm hotel-producao_dados_banco
```

Depois repita os passos 4 e 5.
