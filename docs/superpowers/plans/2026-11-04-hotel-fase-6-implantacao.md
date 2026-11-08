# Fase 6: Implantação. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** sistema em produção no cliente, com backup testado, homologação concluída e manual entregue.

**Architecture:** a imagem de produção da fase 1, mais um contêiner de backup com `pg_dump`, criptografia e envio para armazenamento externo.

**Tech Stack:** Docker Compose, `pg_dump`, `age`, `rclone`, shell POSIX.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`.

- Backup diário, criptografado, fora do servidor, guardado por 30 dias.
- Segredos só em variáveis de ambiente, fora do repositório.
- O procedimento de restauração é documentado e testado antes da entrada em produção.
- **Dependem do cliente:** domínio, VPS no Brasil e armazenamento dos backups. Sem eles, as Tarefas 3 e 4 ficam paradas. Nunca usar credenciais reais em teste local.

## Review Focus

- Falha no `pg_dump` ou no envio: o script termina com erro e não apaga os backups antigos. (Tarefa 1)
- Backup de 0 bytes ou corrompido: é detectado antes do envio. (Tarefa 1)
- Migration com erro no deploy: a aplicação não sobe com o banco em estado parcial, e o Compose mostra o erro. (Tarefa 3)
- Servidor reiniciado: todos os serviços voltam sozinhos e o banco mantém os dados. (Tarefa 3)
- Restauração em servidor vazio: o sistema volta com os mesmos dados e totais. (Tarefa 2)

---

### Tarefa 1: Backup automático

**Files:**
- Create: `infra/backup/Dockerfile`, `infra/backup/backup.sh`, `infra/backup/restaurar.sh`, `infra/backup/teste-backup.sh`
- Modify: `infra/docker-compose.prod.yml`, `infra/.env.prod.example`

**Interfaces:**
- Produces:
  - `backup.sh`: gera `hotel-AAAAMMDD-HHMMSS.sql.gz.age`, valida, envia para `$BACKUP_DESTINO` com `rclone` e remove remotos com mais de 30 dias. Código de saída diferente de 0 em qualquer falha.
  - `restaurar.sh <arquivo>`: baixa, descriptografa e restaura em um banco vazio.
  - Variáveis: `BACKUP_DESTINO`, `BACKUP_CHAVE_PUBLICA`, `BACKUP_CHAVE_PRIVADA_ARQUIVO` (só usada na restauração), `RCLONE_CONFIG_*`

- [ ] **Passo 1: Escrever o teste que falha, `teste-backup.sh`.** Usa destino local (`rclone` com pasta temporária), o Compose de teste e uma chave `age` gerada na hora. Verifica:
  - um backup bem-sucedido gera um arquivo que não contém o texto `CREATE TABLE`;
  - com o banco parado, `backup.sh` termina com código diferente de 0, e os arquivos existentes continuam lá;
  - com um `pg_dump` falso que devolve vazio, `backup.sh` falha sem enviar nada;
  - um arquivo remoto com data de 31 dias é removido, e um de 29 dias é mantido.
- [ ] **Passo 2: Rodar e ver falhar.** `sh infra/backup/teste-backup.sh`. Esperado: FAIL, script ausente.
- [ ] **Passo 3: Implementar** com `set -eu` e `pipefail`. Validar com `gzip -t` antes de criptografar. Remover os antigos só depois de um envio bem-sucedido. O agendamento é às 03:00, no fuso de Brasília, dentro do contêiner.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: todas as verificações OK.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ops): adiciona backup criptografado`).

### Tarefa 2: Restauração testada e seed de homologação

**Files:**
- Create: `infra/backup/teste-restauracao.sh`, `src/lib/db/seed-homologacao.ts`, `docs/operacao/restauracao.md`
- Modify: `package.json`

**Interfaces:**
- Consumes: `backup.sh`, `restaurar.sh`, `relatorioMovimentacoes`.
- Produces:
  - `npm run seed:homologacao`: cria categorias, quartos, hóspedes fictícios, reservas e movimentos. Recusa rodar com `NODE_ENV=production`, a menos que `HOMOLOGACAO=1` esteja definido.
  - `npm run conferir:totais -- --de <data> --ate <data>`: imprime contagem de reservas, pagos e saldo, para comparar antes e depois.

- [ ] **Passo 1: Escrever o teste que falha, `teste-restauracao.sh`.** Sobe o Compose local, roda o seed, grava `conferir:totais`, faz backup, destrói o volume do banco, sobe um banco vazio, restaura, sobe a aplicação. Verifica que `conferir:totais` é idêntico, `/api/saude` responde 200, e o login do administrador funciona.
- [ ] **Passo 2: Rodar e ver falhar.** `sh infra/backup/teste-restauracao.sh`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** o seed e o conferidor, e escrever `docs/operacao/restauracao.md` com o passo a passo e onde guardar a chave privada, que nunca fica no servidor.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: totais idênticos.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ops): adiciona teste de restauração e seed de homologação`).

### Tarefa 3: Ambiente do cliente

**Requer:** domínio, VPS e armazenamento fornecidos pelo cliente. O usuário configura as contas e os segredos. Quem executa o plano não digita senhas nem chaves reais.

**Files:**
- Create: `docs/operacao/deploy.md`, `infra/deploy.sh`

**Interfaces:**
- Produces: `infra/deploy.sh`: `git pull`, build, sobe `db`, roda as migrations como passo separado, e só sobe `app` se elas passarem.

- [ ] **Passo 1: Escrever `deploy.md`:** requisitos da VPS (2 vCPU, 4 GB), firewall com só 22, 80 e 443 abertos, acesso SSH por chave, atualizações automáticas de segurança, instalação do Docker, DNS, preenchimento do `.env`.
- [ ] **Passo 2: Implementar `infra/deploy.sh`** e configurar `restart: unless-stopped` em todos os serviços do Compose.
- [ ] **Passo 3: Verificar o caso de falha, localmente.** Rodar `infra/deploy.sh` com uma migration propositalmente inválida. Esperado: código de saída diferente de 0, e `app` não é iniciada. Remover a migration em seguida.
- [ ] **Passo 4: O usuário prepara a VPS** seguindo `deploy.md`, e roda `infra/deploy.sh` e `npm run instalar`.
- [ ] **Passo 5: Verificar no servidor.** `curl https://<dominio>/api/saude` responde `{"ok":true}`. Após `sudo reboot`, responde de novo sem intervenção. Em seguida, o backup agendado aparece no destino.
- [ ] **Passo 6: Testar a restauração** em uma segunda máquina ou banco temporário, com um backup real. Esperado: `conferir:totais` igual.
- [ ] **Passo 7: Avisar o usuário** (sugestão: `docs(ops): adiciona guia de deploy`).

### Tarefa 4: Homologação, manual e entrada em produção

**Files:**
- Create: `docs/operacao/homologacao.md`, `docs/manual/manual-do-usuario.md`

**Interfaces:**
- Consumes: o sistema implantado na Tarefa 3, com o seed de homologação.

- [ ] **Passo 1: Escrever o roteiro `homologacao.md`,** com uma linha por critério de sucesso da spec e um cenário para cada perfil, em formato de checklist para o cliente marcar:
  - ciclo da reserva ao comprovante, em celular e computador;
  - duas pessoas tentando reservar o mesmo quarto;
  - fechamento de caixa comparado com lançamentos e relatórios;
  - restrições de cada perfil;
  - QR Code do comprovante e da porta.
- [ ] **Passo 2: Escrever o manual curto,** organizado por tarefa diária, por exemplo "Como fazer check-in" e "Como fechar o caixa". Sem jargão técnico.
- [ ] **Passo 3: Levar ao usuário os pontos da seção 12 da spec** para confirmar com o cliente. O que mudar volta como ajuste antes da entrada em produção.
- [ ] **Passo 4: O cliente executa o roteiro,** e o usuário registra o resultado. Erros encontrados viram correções com teste próprio, pelo fluxo de `superpowers:systematic-debugging`.
- [ ] **Passo 5: Preparar a entrada em produção.** Com aprovação do usuário: destruir os dados de homologação, rodar `npm run instalar`, cadastrar categorias, quartos, tarifas, usuários reais e dados do hotel, imprimir as folhas de QR Code e configurar o Wi-Fi.
- [ ] **Passo 6: Verificar antes de liberar.** Fazer login como administrador, confirmar que o backup da noite anterior está no destino e que nenhum dado fictício aparece no dashboard e nos relatórios.
- [ ] **Passo 7: Avisar o usuário** (sugestão: `docs: adiciona roteiro de homologação e manual`).
