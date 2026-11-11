# Sistema de Hotel: convenções comuns dos planos

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

Leia este arquivo e a spec antes de executar qualquer plano de fase. As fases rodam em ordem, e cada uma assume a anterior concluída:

1. `2026-11-04-hotel-fase-1-fundacao.md`
2. `2026-11-04-hotel-fase-2-cadastros.md`
3. `2026-11-04-hotel-fase-3-operacao.md`
4. `2026-11-04-hotel-fase-4-financeiro.md`
5. `2026-11-04-hotel-fase-5-visao-geral.md`
6. `2026-11-04-hotel-fase-6-implantacao.md`

## Restrições globais

- **Não executar `git commit`.** O último passo de cada tarefa é avisar o usuário que ela está pronta, listando os arquivos e sugerindo a mensagem de commit. O usuário faz o commit.
- Valores em centavos inteiros (`integer`), nunca `float`.
- Datas de estadia são `date`, tratadas como texto `AAAA-MM-DD` (tipo `DataISO`). O fuso operacional é `America/Sao_Paulo`.
- Interface em português, com R$ e datas dd/mm/aaaa, funcionando a partir de 360 px de largura.
- Código, tabelas e funções de domínio em português, como na spec.
- Telas nunca acessam o banco. Módulos só chamam `service.ts` de outros módulos, conforme o grafo da seção 2 da spec.
- Nenhum dado pessoal em log.

## Decisões que complementam a spec

- `alocacoes` usa colunas `entrada` e `saida` em vez de uma coluna `daterange`, com a restrição `EXCLUDE USING gist (quarto_id WITH =, daterange(entrada, saida, '[)') WITH &&) WHERE (ativa)`. O comportamento é o mesmo da spec, e as colunas ficam simples no Drizzle.
- O módulo `lgpd` é acrescentado na fase 5. A anonimização precisa consultar hospedagens e saldos, e colocá-la em `hospedes` criaria um ciclo de dependência.
- As tabelas de links e a geração de QR Code entram na fase 4, porque o comprovante as usa. A página pública segue na fase 5.
- O link do hóspede é criado de forma preguiçosa e idempotente, na primeira vez que a ficha da reserva ou um comprovante precisa dele. A expiração é calculada a partir de `reservas.encerrada_em`, sem coluna própria.
- `comprovantes` guarda os dados impressos em `dados jsonb`, para que a segunda via seja idêntica mesmo que o cadastro mude.

## Comandos

| Comando | Efeito |
|---|---|
| `docker compose -f infra/docker-compose.dev.yml up -d` | Sobe o PostgreSQL de desenvolvimento (porta 5432) e o de teste (porta 5433) |
| `npm run dev` | Aplicação em `http://localhost:3000` |
| `npm run db:gerar` | Gera migration a partir dos `schema.ts` |
| `npm run db:gerar -- --custom --name=<nome>` | Cria migration SQL vazia para escrever à mão |
| `npm run db:migrar` | Aplica as migrations |
| `npm run test:unit` | Vitest, pasta `testes/unitarios`, sem banco |
| `npm run test:int` | Vitest, pasta `testes/integracao`, com o banco de teste, um arquivo por vez |
| `npm run test:e2e` | Playwright, arquivos `testes/navegador/*.spec.ts` |
| `npm run lint` e `npm run typecheck` | Devem passar ao fim de toda tarefa |

## Interfaces compartilhadas

Todas são criadas na fase 1 e usadas em todas as fases.

```ts
// src/lib/datas.ts
type DataISO = string; // 'AAAA-MM-DD'

// src/lib/db/index.ts
const db: Database;
type Db = Database | Transacao; // aceito por qualquer serviço que participe de transação

// src/lib/erros.ts
class ErroNegocio extends Error { constructor(codigo: string, mensagem: string, link?: string) }
class ErroPermissao extends Error {}
class ErroNaoEncontrado extends Error { constructor(entidade: string) }
class ErroValidacao extends Error { constructor(campos: Record<string, string>) }

// src/modules/acesso/permissoes.ts
type Permissao = /* união dos códigos do catálogo da fase 1 */;

// src/modules/acesso/service.ts
type Ator = { usuarioId: string; nome: string; permissoes: ReadonlySet<Permissao> };
function exigirPermissao(ator: Ator, permissao: Permissao): void; // lança ErroPermissao
function registrarAuditoria(tx: Db, ev: {
  ator: Ator | null; acao: string; entidade: string; entidadeId: string;
  antes?: unknown; depois?: unknown;
}): Promise<void>;

// src/lib/acao.ts: usado em toda ação de servidor
type ResultadoAcao<T> =
  | { ok: true; dados: T }
  | { ok: false; tipo: 'negocio' | 'permissao' | 'validacao' | 'nao_encontrado' | 'inesperado';
      mensagem: string; campos?: Record<string, string>; link?: string; ocorrencia?: string };
function executarAcao<T>(fn: () => Promise<T>): Promise<ResultadoAcao<T>>;

// src/modules/acesso/sessao-next.ts
function obterAtor(): Promise<Ator>; // lê o cookie; sem sessão válida, redireciona para /login
```

## Padrões de código

- **Serviço:** `async function nome(ator: Ator, entrada: Entrada, tx: Db = db): Promise<Saida>`. A primeira linha chama `exigirPermissao`, a segunda valida `entrada` com Zod e, em erro, lança `ErroValidacao`. Funções internas chamadas por outros módulos dentro de uma transação recebem `tx` como primeiro parâmetro e não checam permissão.
- **Regras puras:** ficam em `rules.ts`, sem acesso ao banco, e são testadas em `testes/unitarios/<modulo>/`.
- **Ação de servidor:** `'use server'` em `actions.ts` ao lado da tela. Sempre `executarAcao(async () => servico(await obterAtor(), entrada))`.
- **Formulário:** sempre `useFormulario(acao, { limparAoSalvar? })` de `src/ui/formulario.ts`, com `<form {...form}>` e `<BotaoEnviar enviando={enviando}>`. Não usar `<form action={...}>` em formulários de dados, porque o React limpa os campos mesmo quando a ação volta com erro.
- **Ação destrutiva:** usar `<Confirmar>` de `src/ui/confirmar.tsx` dentro do formulário.
- **Página:** toda página chama `obterAtor()` e, sem permissão, devolve `<AcessoNegado />`. Layouts não rerrenderizam na navegação, então o layout não protege a página.
- **Gestão de acesso:** quem gerencia usuários e perfis só atua sobre acesso igual ou menor que o próprio (`ACESSO_SUPERIOR`). Por isso, testes que agem sobre administradores usam `atorCom(...PERMISSOES)`.
- **Leitura entre módulos:** consultas de tela e listas podem ler tabelas de outros módulos com joins, só para mostrar dados. Toda escrita passa pelo serviço do módulo dono. Os `schema.ts` podem importar tabelas de outros módulos para chaves estrangeiras.
- **Módulo `acesso`:** login e sessões ficam em `service.ts`, e a gestão de usuários, perfis e auditoria em `gestao.ts`.
- **Tabelas:** PK `id uuid default gen_random_uuid()`. Cada módulo declara as suas em `schema.ts`, e `src/lib/db/drizzle.config.ts` lê `./src/modules/*/schema.ts`.
- **Testes de integração:** `beforeEach(limparBanco)`. Criam dados com as fábricas de `testes/apoio/fabricas.ts`, que cada fase amplia, e autores com `atorCom(...permissoes)`.
- **Ajudantes de teste:** `ultimaAuditoria()`, `contarX()`, `forcarX()` e leituras diretas como `obterParcela(id)` ficam em `testes/apoio/ajudantes.ts`, criados conforme os testes pedirem. Nos trechos de teste dos planos, variáveis como `a`, `rec`, `ger` e `hoje` são dados de preparação do próprio teste.
- **Permissão nos testes:** todo método de serviço com permissão tem um teste que chama com `atorCom()` e espera `ErroPermissao`. Isso vale para todas as tarefas, mesmo sem aparecer na lista de testes.

## Catálogo de permissões

| Área | Códigos |
|---|---|
| Acesso | `usuarios.gerenciar`, `perfis.gerenciar`, `auditoria.ver`, `hotel.configurar` |
| Hóspedes | `hospedes.ver`, `hospedes.editar`, `hospedes.ver_documento`, `hospedes.anonimizar` |
| Quartos | `quartos.ver`, `quartos.configurar`, `quartos.alterar_limpeza`, `quartos.bloquear` |
| Tarifas | `tarifas.ver`, `tarifas.configurar` |
| Reservas | `reservas.ver`, `reservas.criar`, `reservas.editar`, `reservas.cancelar`, `reservas.ajustar_valor` |
| Hospedagens | `hospedagens.ver`, `hospedagens.checkin`, `hospedagens.checkout`, `hospedagens.checkin_quarto_em_limpeza`, `hospedagens.checkout_com_saldo` |
| Cobrança | `contas.ver`, `contas.lancar_extra`, `contas.conceder_desconto`, `pagamentos.registrar`, `pagamentos.estornar`, `parcelas.baixar`, `comprovantes.emitir`, `links.revogar` |
| Caixa | `caixa.ver`, `caixa.operar`, `caixa.fechar_qualquer`, `despesas.gerenciar` |
| Visão geral | `dashboard.ver`, `relatorios.operacionais`, `relatorios.financeiros` |

| Perfil inicial | Permissões |
|---|---|
| Administrador | Todas, sempre (`acesso_total`) |
| Gerente | Todas, exceto `usuarios.gerenciar`, `perfis.gerenciar` e `hotel.configurar` |
| Recepção | `hospedes.ver/editar/ver_documento`, `quartos.ver`, `tarifas.ver`, `reservas.ver/criar/editar/cancelar`, `hospedagens.ver/checkin/checkout`, `contas.ver/lancar_extra`, `pagamentos.registrar`, `comprovantes.emitir`, `caixa.ver/operar`, `dashboard.ver` |
| Governança | `quartos.ver/alterar_limpeza/bloquear` |
| Financeiro | `hospedes.ver`, `reservas.ver`, `contas.ver`, `pagamentos.registrar/estornar`, `parcelas.baixar`, `comprovantes.emitir`, `caixa.ver/operar/fechar_qualquer`, `despesas.gerenciar`, `dashboard.ver`, `relatorios.financeiros` |
