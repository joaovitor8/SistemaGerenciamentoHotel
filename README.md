# Sistema de Gerenciamento de Hotel

Sistema web para reservas, hospedagens, quartos, financeiro e relatórios de um hotel ou pousada.

## Organização

| Pasta | Conteúdo |
|---|---|
| `src/` | O sistema: telas (`app`), regras de negócio (`modules`), componentes (`ui`), utilitários e banco (`lib`) |
| `testes/` | Testes unitários, de integração, de navegador e arquivos de apoio |
| `infra/` | Docker, Compose e configuração do HTTPS |
| `docs/` | Especificação e planos |

## Desenvolvimento

Requer Node 24 e Docker.

```bash
cp .env.example .env
docker compose -f infra/docker-compose.dev.yml up -d
npm ci
npm run db:migrar
ADMIN_NOME="Admin" ADMIN_EMAIL="admin@exemplo.com" ADMIN_SENHA="troque-esta-senha" npm run instalar
npm run dev
```

## Testes

```bash
npm run test:unit
npm run test:int
npx playwright install chromium
npm run test:e2e
```

Os testes de integração e de navegador usam o banco da porta 5433, e não devem rodar ao mesmo tempo.

## Produção

O passo a passo completo está em `docs/operacao/deploy.md`, e o de backup em `docs/operacao/restauracao.md`.
Em resumo: copie `infra/.env.prod.example` para `infra/.env` no servidor, preencha os valores e rode:

```bash
sh infra/deploy.sh
```

Depois crie o primeiro administrador:

```bash
docker compose -f infra/docker-compose.prod.yml exec -e ADMIN_NOME="Admin" -e ADMIN_EMAIL="admin@exemplo.com" -e ADMIN_SENHA="troque-esta-senha" app node dist-scripts/instalar-cli.cjs
```
