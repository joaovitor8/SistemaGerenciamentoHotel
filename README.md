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

- **Mapa de reservas** por quarto e dia, com reserva em um clique e bloqueio de venda dupla, inclusive com dois salvamentos ao mesmo tempo (as gravações passam uma de cada vez, com trava entre processos).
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
| Dados | Arquivos JSON, um por coleção (pasta `dados/`), com transações, trava entre processos, gravação atômica e chaves de idempotência; feito para trocar depois por um banco NoSQL |
| Validação | Zod em toda entrada do servidor |
| Interface | Tailwind CSS 4, Radix (diálogos), PDF com @react-pdf, QR Code |
| Testes | Vitest (unitários e integração gravando arquivos de verdade) e Playwright (navegador) |
| Produção | `npm start` (Next.js), backup diário da pasta de dados criptografado por `age` e enviado com `rclone` |

Arquitetura em módulos por assunto (`src/modules/reservas`, `cobranca`, `caixa`, `qrcode`, `lgpd`...). Cada módulo só é alterado pelo próprio serviço, e todo serviço confere a permissão antes de validar e gravar. Detalhes em `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`.

## Organização

| Pasta | Conteúdo |
|---|---|
| `src/` | O sistema: telas (`app`), regras de negócio (`modules`), componentes (`ui`), utilitários e dados (`lib`) |
| `testes/` | Testes unitários, de integração, de navegador e arquivos de apoio |
| `infra/` | Scripts de backup e restauração da pasta de dados |
| `docs/` | Especificação, planos, guias de operação e manual do usuário |

## Desenvolvimento

Requer Node 24. Os dados ficam na pasta `dados/` (definida por `DADOS_DIR` no `.env`), fora do Git.

```bash
cp .env.example .env
npm ci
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

Os testes de integração e de navegador usam pastas de dados próprias, na pasta temporária do sistema (nunca a `dados/` de desenvolvimento).

## Produção

Num servidor com Node 24, na pasta do projeto:

```bash
npm ci
npm run build
DADOS_DIR=/caminho/dos/dados APP_URL=https://seu-dominio npm start
```

Na primeira vez, crie os perfis e o administrador com `npm run instalar` (com `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA`, como no desenvolvimento). Use um proxy com HTTPS na frente do `npm start`. O backup da pasta de dados está em `docs/operacao/restauracao.md`.
