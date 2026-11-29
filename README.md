# Recepção Fácil

[![CI](https://github.com/joaovitor8/SistemaGerenciamentoHotel/actions/workflows/ci.yml/badge.svg)](https://github.com/joaovitor8/SistemaGerenciamentoHotel/actions/workflows/ci.yml)

Sistema web de recepção para pousadas e hotéis: reservas, check-in e check-out, limpeza dos quartos, caixa, pagamentos, comprovantes com QR Code, relatórios e LGPD. Funciona no computador do balcão e no celular da equipe.

![Mapa de reservas](public/apresentacao/mapa.webp)

<p>
  <img src="public/apresentacao/dashboard.webp" alt="Resumo do dia" width="58%">
  <img src="public/apresentacao/quartos-celular.webp" alt="Quartos no celular" width="19%">
  <img src="public/apresentacao/hospede-celular.webp" alt="Página do hóspede pelo QR Code" width="19%">
</p>

## O que ele faz

- **Mapa de reservas** por quarto e dia, com reserva em um clique e bloqueio de venda dupla, inclusive com dois salvamentos ao mesmo tempo (restrição de exclusão no PostgreSQL).
- **Estadia completa:** check-in com acompanhantes, conta com extras e descontos, check-out que manda o quarto para a limpeza.
- **Pagamentos:** dinheiro, PIX, débito e crédito parcelado, com parcelas previstas, taxa da maquininha, estornos e proteção contra clique duplo.
- **Caixa por turno:** sangria, reforço, despesas da gaveta e fechamento com a diferença entre o esperado e o contado.
- **Comprovantes em PDF** com numeração sem buracos e um QR Code para o hóspede ver a conta e o Wi-Fi no celular.
- **Quartos e governança:** situação de cada quarto e botões grandes de limpeza para o celular; QR Code na porta.
- **Tarifas por temporada**, relatórios com CSV e versão para impressão, e um dashboard do dia.
- **Perfis de acesso configuráveis** e auditoria de estornos, descontos, fechamentos e anonimizações.
- **LGPD:** CPF mascarado, exportação dos dados do hóspede e anonimização que mantém os totais financeiros.

## Demonstração

Com `DEMO=1`, o endereço principal mostra a página de apresentação para quem não está logado, e o login ganha botões "Entrar como Gerente / Recepção / Governança / Financeiro", sem senha. Os dados fictícios voltam ao original todo dia às 04:00.

## Tecnologia

| Parte | Escolha |
|---|---|
| Aplicação | Next.js 16 (App Router, Server Components e Server Actions), React 19, TypeScript |
| Banco | PostgreSQL 17 com Drizzle ORM; regras de concorrência no banco (restrições de exclusão, travas por linha, chaves de idempotência) |
| Validação | Zod em toda entrada do servidor |
| Interface | Tailwind CSS 4, Radix (diálogos), PDF com @react-pdf, QR Code |
| Testes | Vitest (unitários e integração com PostgreSQL real) e Playwright (navegador) |
| Produção | Docker Compose, Caddy (HTTPS automático), backup diário com `pg_dump` criptografado por `age` e enviado com `rclone` |

Arquitetura em módulos por assunto (`src/modules/reservas`, `cobranca`, `caixa`, `qrcode`, `lgpd`...). Cada módulo só é alterado pelo próprio serviço, e todo serviço confere a permissão antes de validar e gravar. Detalhes em `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`.

## Organização

| Pasta | Conteúdo |
|---|---|
| `src/` | O sistema: telas (`app`), regras de negócio (`modules`), componentes (`ui`), utilitários e banco (`lib`) |
| `testes/` | Testes unitários, de integração, de navegador e arquivos de apoio |
| `infra/` | Docker, Compose, HTTPS, deploy e backup |
| `docs/` | Especificação, planos, guias de operação e manual do usuário |

## Desenvolvimento

Requer Node 24 e Docker.

```bash
cp .env.example .env
docker compose -f infra/docker-compose.dev.yml up -d
npm ci
npm run db:migrar
ADMIN_NOME="Admin" ADMIN_EMAIL="admin@exemplo.com" ADMIN_SENHA="troque-esta-senha" npm run instalar
npm run seed:homologacao   # dados fictícios para ver o sistema cheio
npm run dev
```

## Testes

```bash
npm run test:unit
npm run test:int
npx playwright install chromium
npm run test:e2e
```

Os testes de integração e de navegador usam o banco da porta 5433, e não devem rodar ao mesmo tempo. O backup e a restauração têm testes próprios em `infra/backup/teste-backup.sh` e `infra/backup/teste-restauracao.sh`.

## Produção

O passo a passo completo está em `docs/operacao/deploy.md`, e o de backup em `docs/operacao/restauracao.md`.
Em resumo: copie `infra/.env.prod.example` para `infra/.env` no servidor, preencha os valores e rode:

```bash
sh infra/deploy.sh
```
