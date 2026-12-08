# Troca do PostgreSQL por arquivos JSON — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o PostgreSQL/Drizzle por uma camada de coleções gravada em `dados/<tabela>.json`, mantendo o comportamento do sistema.

**Architecture:** Uma classe `Armazem` (pasta de dados + cache em memória + fila de transações + trava entre processos) entrega coleções tipadas declaradas com `colecao<T>()`. O `db` exportado por `src/lib/db/index.ts` passa a ser um `Armazem`; os módulos trocam as consultas Drizzle por `listar/buscar/inserir/atualizar/remover` + `filter/sort/reduce` em TypeScript.

**Tech Stack:** Next.js 16, TypeScript, Node `fs/promises`, `node:async_hooks` (AsyncLocalStorage), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-banco-json-design.md`

## Global Constraints

- Um arquivo por tabela: `<DADOS_DIR>/<nome_da_tabela>.json`, com o **mesmo nome da tabela no Postgres** (ex.: `perfil_permissoes.json`), conteúdo = array de registros, indentado com 2 espaços.
- `DADOS_DIR` padrão `./dados`; `dados/` no `.gitignore`.
- Campos `timestamp` voltam como `Date`; campos `date` continuam string `AAAA-MM-DD`; campos anuláveis são `null` (nunca ausentes) em todo registro gravado.
- Nenhuma mensagem de erro ou regra de negócio muda. As asserções de comportamento dos testes existentes não mudam; só a preparação (fábricas, limpeza, consultas diretas ao banco).
- Ao final, nenhum import de `drizzle-orm`, `drizzle-kit` ou `postgres` em `src/`, `testes/`, `infra/`.
- **O usuário faz todos os commits.** Onde o plano diz "Ponto de commit", pare e avise o usuário; não rode `git commit`.

## Review Focus

1. Duas requisições ao mesmo tempo reservando o mesmo quarto no mesmo período → só uma grava; a outra recebe o `ErroNegocio` de quarto indisponível. (Task 6)
2. Processo morto no meio de um commit (sobra um `*.json.tmp`) → ao reabrir, os `.json` são JSON válido e o `.tmp` é ignorado. (Task 1)
3. O reset da demo (outro processo) grava enquanto o app roda → o app passa a ver os dados novos sem reiniciar. (Task 1)
4. Quem chama altera o objeto devolvido por `listar`/`buscar` sem gravar → o dado guardado não muda. (Task 1)
5. Busca de hóspede "joao" encontra "João" (sem acento, sem diferenciar maiúsculas), como o `unaccent`+`ilike` de hoje. (Task 5)

---

### Task 1: Camada de coleções (`Armazem` + `colecao`)

Não mexe em nada existente: arquivos novos, testados isoladamente.

**Files:**
- Create: `src/lib/db/colecao.ts`
- Create: `src/lib/db/armazem.ts`
- Test: `testes/unitarios/db/armazem.test.ts`

**Interfaces:**
- Produces (em `colecao.ts`):
  ```ts
  export type Unico<T> = { nome: string; campos: (keyof T)[]; quando?: (d: T) => boolean };
  export type DefColecao<T> = {
    nome: string;                 // nome da tabela = nome do arquivo
    chave: (keyof T)[];           // padrão ["id"]; compostas: ex. ["perfilId", "permissao"]
    datas: (keyof T)[];           // campos que viram Date ao carregar
    padroes: () => Partial<T>;    // valores padrão no inserir (inclui null dos anuláveis)
    unicos: Unico<T>[];
  };
  export function colecao<T>(nome: string, opcoes?: Partial<Omit<DefColecao<T>, "nome">>): DefColecao<T>;
  export type Filtro<T> = string | ((d: T) => boolean); // string = id
  export interface Colecao<T> {
    listar(filtro?: (d: T) => boolean): Promise<T[]>;
    buscar(filtro: Filtro<T>): Promise<T | undefined>;
    inserir(doc: Partial<T>): Promise<T>;           // gera id (randomUUID) se chave = ["id"] e faltar
    atualizar(filtro: Filtro<T>, mudancas: Partial<T>): Promise<T[]>; // devolve os atualizados
    remover(filtro: Filtro<T>): Promise<T[]>;       // devolve os removidos
  }
  export class ErroUnico extends Error { constructor(public readonly restricao: string) }
  ```
- Produces (em `armazem.ts`):
  ```ts
  export interface Acesso {
    colecao<T>(def: DefColecao<T>): Colecao<T>;
    transacao<R>(fn: (tx: Acesso) => Promise<R>): Promise<R>;
  }
  export class Armazem implements Acesso {
    constructor(pasta: string);
    esvaziar(exceto?: string[]): Promise<void>; // zera todas as coleções (arquivos *.json da pasta + as em cache) menos as citadas
    verificar(): Promise<void>;                 // escreve e lê um arquivo de prova; lança se a pasta não serve
  }
  ```

- [ ] **Step 1: Write the failing tests** em `testes/unitarios/db/armazem.test.ts`. Cada teste usa `new Armazem(<pasta temporária nova em os.tmpdir()>)` e uma coleção de teste `colecao<Item>("itens", { datas: ["criadoEm"], padroes: () => ({ criadoEm: new Date(), nota: null }), unicos: [{ nome: "itens_codigo", campos: ["codigo"], quando: (d) => d.codigo !== null }] })`:
  - `inserir gera id e aplica padrões`: `id` casa `/^[0-9a-f-]{36}$/`, `nota === null`, `criadoEm instanceof Date`.
  - `grava em <pasta>/itens.json indentado`: o arquivo existe e `JSON.parse` dá um array de 1 item; o texto contém `"\n  {"`.
  - `datas voltam como Date depois de reabrir`: novo `Armazem` na mesma pasta → `buscar(id)` tem `criadoEm instanceof Date` com o mesmo `getTime()`.
  - `transação é tudo-ou-nada`: `transacao` que insere 2 itens e lança `new Error("x")` → rejeita com "x"; `listar()` dá `[]`; o arquivo não existe.
  - `transação interna desfaz só a si mesma`: dentro de `transacao`, insere A; `await tx.transacao(...)` que insere B e lança, capturado; insere C → no fim `listar()` tem A e C.
  - `db.transacao dentro de transação não trava`: dentro de `a.transacao`, chamar `a.transacao(async (t) => t.colecao(itens).inserir({...}))` resolve (timeout do teste 2 s) e o item aparece depois do commit.
  - `unicidade`: inserir `codigo: "X"` duas vezes → a segunda rejeita com `ErroUnico` e `restricao === "itens_codigo"`; dois com `codigo: null` passam; `atualizar` que repete o código também rejeita.
  - `restrição sem campos só com quando`: coleção com `unicos: [{ nome: "um_aberto", campos: [], quando: (d) => d.fechado === null }]` → dois registros com `fechado: null` rejeita com `ErroUnico("um_aberto")`; com `fechado` preenchido, vários passam.
  - `escrita fora de transação é imediata`: `colecao(itens).inserir` sem `transacao` → arquivo gravado.
  - `alterar o objeto devolvido não altera o dado` (Review Focus 4): `const d = await buscar(id); d.nome = "mudou"` → `buscar(id)` ainda tem o nome original.
  - `ignora .tmp abandonado` (Review Focus 2): escreve `itens.json` válido e um `itens.json.tmp` com lixo → novo `Armazem` lista os itens do `.json`.
  - `vê gravação de outro processo` (Review Focus 3): instâncias `a` e `b` na mesma pasta; `a` lista (carrega cache); `b` insere; `a.colecao(itens).listar()` já contém o item de `b`.
  - `duas instâncias concorrentes não perdem gravação`: `a` e `b` incrementam o campo `valor` do mesmo registro 20 vezes cada, em paralelo (`Promise.all`), cada incremento numa `transacao` com ler-e-gravar → valor final 40.
  - `esvaziar mantém as citadas`: coleções `itens` e `outros` com dados; `esvaziar(["outros"])` → `itens` vazia, `outros` intacta.
  - `chave composta`: `colecao<{ a: string; b: string }>("pares", { chave: ["a", "b"] })` não ganha `id`; `buscar((d) => d.a === "1" && d.b === "2")` encontra.

- [ ] **Step 2: Run to verify they fail**

Run: `npm run test:unit -- armazem`
Expected: FAIL (módulo `@/lib/db/armazem` não existe).

- [ ] **Step 3: Implement `colecao.ts`** — `colecao()` só monta a `DefColecao` com padrões (`chave: ["id"]`, `datas: []`, `padroes: () => ({})`, `unicos: []`). Unicidade: uma restrição só vale entre registros em que nenhum campo dela é `null`/`undefined` e `quando` (se houver) dá `true`; se o registro gravado e outro registro (outra chave) cumprem isso e têm os mesmos valores nos `campos` (com `campos: []`, sempre iguais), lança `ErroUnico(nome)`.

- [ ] **Step 4: Implement `armazem.ts`**, seguindo exatamente a seção "Camada de dados" do spec:
  - Cache `Map<nome, T[]>` carregado sob demanda (arquivo ausente = `[]`; converte `datas` com `new Date(...)`).
  - Toda leitura devolve `structuredClone`.
  - Fila no processo (cadeia de Promises) + trava entre processos `<pasta>/.trava` (`open(..., "wx")`, nova tentativa a cada 20 ms, apaga se `mtime` > 30 s), mantida a transação inteira.
  - `AsyncLocalStorage` guarda a transação corrente: `transacao` chamada dentro de uma transação vira transação interna (savepoint), sem entrar na fila.
  - Ao pegar a trava e antes de cada leitura fora de transação: lê `<pasta>/.versao`; se mudou, esvazia o cache.
  - Transação: cópias de trabalho por coleção criadas na primeira escrita; savepoint = cópia das cópias, restaurada se a função interna lançar.
  - Commit: escreve todos `<nome>.json.tmp` (`JSON.stringify(lista, null, 2)`), depois `rename` de cada um, depois grava `.versao` (novo `randomUUID()`, também via tmp+rename).
  - Escrita fora de transação = `transacao` de uma operação.

- [ ] **Step 5: Run the tests**

Run: `npm run test:unit -- armazem`
Expected: PASS em todos.

- [ ] **Step 6: Ponto de commit** — avisar o usuário ("camada de coleções JSON").

---

### Task 2: Troca do `db`, schemas como tipos e infraestrutura de teste

A partir daqui, os testes de módulos ainda não convertidos falham; cada Task seguinte deixa os seus verdes.

**Files:**
- Modify: `src/lib/db/index.ts` (todo)
- Modify: os 12 `src/modules/*/schema.ts` (todo)
- Modify: `src/app/api/saude/route.ts`
- Modify: `testes/apoio/db.ts`, `testes/apoio/global-setup.ts`, `testes/vitest.config.mts`
- Modify: `testes/integracao/db/db.test.ts`, `testes/integracao/api/saude.test.ts`
- Modify: `src/lib/busca.ts` (criar) — `normalizarBusca`

**Interfaces:**
- Consumes: Task 1 (`Armazem`, `Acesso`, `colecao`, `ErroUnico`).
- Produces:
  - `src/lib/db/index.ts`: `export const db: Armazem` (pasta = `process.env.DADOS_DIR ?? "dados"`, criada lazy no primeiro uso, reaproveitada em `globalThis` como hoje); `export type Database = Armazem; export type Transacao = Acesso; export type Db = Acesso;`; reexporta `ErroUnico`.
  - Cada `schema.ts`: um `type` por tabela (nomes: `Perfil`, `PerfilPermissao`, `Usuario`, `Sessao`, `Auditoria`, `CaixaTurno`, `CaixaMovimento`, `DespesaCategoria`, `Despesa`, `ContaLancamento`, `Pagamento`, `Parcela`, `Contador`, `Comprovante`, `HospedagemRow`, `HospedagemAcompanhante`, `HospedeRow`, `HotelRow`, `LinkHospede`, `Categoria`, `Quarto`, `Alocacao`, `ReservaRow`, `ReservaNoite`, `Temporada`, `TemporadaValor`; use sufixo `Row` só onde o nome já existe exportado pelo serviço do módulo) e a constante com o **mesmo nome de hoje** (`reservas`, `quartos`, `perfilPermissoes`, ...) = `colecao<Tipo>("<nome_tabela>", {...})`. `datas` = colunas `timestamp`; `padroes` = os `default`/`defaultNow` de hoje + `null` para cada coluna anulável; `chave` composta onde hoje há `primaryKey({ columns })`; `unicos` = cada `unique()`/`uniqueIndex` de hoje, com `nome` igual ao nome da restrição no Postgres e `quando` para os parciais (`hospedes_cpf_unico`: `cpf !== null`; `links_um_ativo_por_reserva`: `revogadoEm === null`; `pagamentos_chave_unica`: `["reservaId","chaveIdempotencia"]`). Mais uma que hoje só existe na migration 0011: em `caixaTurnos`, `{ nome: "caixa_um_turno_aberto", campos: [], quando: (t) => t.fechadoEm === null }`.
  - `src/lib/busca.ts`: `export function normalizarBusca(texto: string): string` → minúsculas, sem acentos (`normalize("NFD").replace(/\p{Diacritic}/gu, "")`).

- [ ] **Step 1: Reescrever `testes/integracao/db/db.test.ts`**: teste `grava e lê uma coleção pelo db do sistema` — `db.colecao(hotel).inserir({ id: 1 })` e `buscar((h) => h.id === 1)` devolve `horarioCheckin === "14:00"`. E em `testes/unitarios/busca.test.ts`: `normalizarBusca("João ÁVILA") === "joao avila"`.

- [ ] **Step 2: Infra de teste** — `vitest.config.mts`: no projeto `int`, `env: { DADOS_DIR: path.join(os.tmpdir(), "hotel-dados-teste") }`; `global-setup.ts`: apaga e recria essa pasta; `apoio/db.ts`: `limparBanco()` = `db.esvaziar()`.

- [ ] **Step 3: Implementar `index.ts`, os 12 `schema.ts` e `busca.ts`** conforme Interfaces.

- [ ] **Step 4: `/api/saude`**: `await db.verificar()` → 200 `{ ok: true }`; erro → 503 `{ ok: false }`. Mantenha o teste `saude.test.ts`, trocando só a preparação.

- [ ] **Step 5: Run**

Run: `npm run test:unit` e `npm run test:int -- db saude`
Expected: PASS.

- [ ] **Step 6: Ponto de commit** ("db passa a ser o armazém JSON").

---

### Tasks 3 a 10: conversão dos módulos

Regras comuns a todas (o implementador de cada Task as segue):

- Trocar cada consulta Drizzle por `tx.colecao(x)` + `filter/map/reduce/sort/slice`. Joins = buscar a outra coleção e montar por `Map` de id.
- `tx.transaction(...)` → `tx.transacao(...)`; `.for("update")` sai (a fila já serializa).
- `ehUnicidade/ehViolacaoUnica(e)` → `e instanceof ErroUnico` (mesmas mensagens).
- `on delete cascade` de hoje: quem remove o pai remove os filhos na mesma transação (`perfil_permissoes` ← `perfis`; `sessoes` ← `usuarios`; `reserva_noites` ← `reservas`; `hospedagem_acompanhantes` ← `hospedagens`; `temporada_valores` ← `temporadas`).
- `check`s de hoje viram `if (...) throw` onde se grava, só se a validação zod do serviço ainda não cobre o caso.
- `ilike`/`unaccent` → `normalizarBusca(campo).includes(normalizarBusca(termo))`.
- `count`/`sum` → `length`/`reduce` (somas em centavos inteiros, como hoje).
- Testes do módulo: trocar só a preparação e consultas diretas ao banco (`db.select...` → `db.colecao(x).listar(...)`). Se um teste chama um serviço de módulo ainda não convertido, converta aquele módulo primeiro.
- Fim de cada Task: `npm run test:int -- <pastas do módulo>` PASS, e "Ponto de commit".

### Task 3: acesso + hotel

**Files:** `src/modules/acesso/{service,gestao,permissoes,instalar-cli}.ts` (os que importam drizzle), `src/modules/hotel/service.ts`, `testes/apoio/fabricas.ts` (`novoUsuario`), `testes/integracao/acesso/*`, `testes/integracao/hotel/*`.

- [ ] **Step 1:** Converter. `obterHotel`: se não houver registro `id === 1`, insere `{ id: 1 }` e devolve sem o `id`. `salvarHotel`: atualiza se existe, senão insere `{ id: 1, ...valores }`.
- [ ] **Step 2:** Run `npm run test:int -- acesso hotel` → PASS.
- [ ] **Step 3:** Ponto de commit.

### Task 4: quartos + tarifas

**Files:** `src/modules/quartos/service.ts`, `src/modules/tarifas/service.ts`, `src/app/(painel)/admin/categorias/actions.ts`, `src/app/(painel)/admin/quartos/actions.ts` (só se usarem Drizzle direto), `testes/integracao/{quartos,tarifas}/*`.

- [ ] **Step 1:** Converter. `garantirPeriodoLivre` de tarifas: sobreposição com intervalo fechado `[inicio, fim]` → `outra.inicio <= fim && inicio <= outra.fim` (comparação de strings `AAAA-MM-DD`), ignorando `ignorarId`. Remover `ehViolacaoSobreposicao`/`23P01`.
- [ ] **Step 2:** Run `npm run test:int -- quartos tarifas` → PASS.
- [ ] **Step 3:** Ponto de commit.

### Task 5: hospedes

**Files:** `src/modules/hospedes/service.ts`, `testes/integracao/hospedes/*`.

- [ ] **Step 1: Teste novo** (Review Focus 5) em `testes/integracao/hospedes/service.test.ts`: `busca sem acento e sem maiúsculas` — cria hóspede "João Ávila"; a busca da listagem com termo `"joao avila"` o encontra.
- [ ] **Step 2:** Converter (inclui a busca com `normalizarBusca` e a paginação `HOSPEDES_POR_PAGINA`).
- [ ] **Step 3:** Run `npm run test:int -- hospedes` → PASS.
- [ ] **Step 4:** Ponto de commit.

### Task 6: reservas + alocações

**Files:** `src/modules/reservas/{service,alocacoes}.ts`, `src/app/(painel)/reservas/[id]/page.tsx` (se usar Drizzle direto), `testes/integracao/reservas/*`.

- [ ] **Step 1: Teste novo** (Review Focus 1) em `testes/integracao/reservas/alocacoes.test.ts`: `duas reservas simultâneas no mesmo quarto: só uma grava` — `Promise.allSettled` de duas `criarReserva` com mesmo quarto e período → exatamente 1 `fulfilled`; a `rejected` é `ErroNegocio` com `codigo` igual ao de quarto indisponível usado hoje em `alocacoes.ts`; `listar` de `alocacoes` ativas desse quarto tem 1.
- [ ] **Step 2:** Converter. `garantirLivre` vira a única proteção: sobreposição meio-aberta `[entrada, saida)` → `a.entrada < saida && entrada < a.saida`, só `ativa`, mesmo `quartoId`, ignorando `ignorarId`. `alocar`/`moverAlocacao` deixam de usar savepoint e `traduzirCorrida`; remover o tratamento de `23P01`.
- [ ] **Step 3:** Run `npm run test:int -- reservas` → PASS.
- [ ] **Step 4:** Ponto de commit.

### Task 7: qrcode + caixa

**Files:** `src/modules/qrcode/{service,pagina}.ts`, `src/modules/caixa/{service,despesas}.ts`, `src/app/(painel)/reservas/[id]/link-hospede.tsx`, `src/app/(painel)/financeiro/caixa/page.tsx` (se usarem Drizzle direto), `testes/integracao/{qrcode,caixa}/*`.

- [ ] **Step 1:** Converter. A regra "um turno aberto" já está declarada em `caixaTurnos` (Task 2) e lança `ErroUnico("caixa_um_turno_aberto")`; o `ehViolacaoUnica` de `caixa/service.ts` passa a checar isso, com a mesma mensagem de hoje.
- [ ] **Step 2:** Run `npm run test:int -- qrcode caixa` → PASS.
- [ ] **Step 3:** Ponto de commit.

### Task 8: cobranca

**Files:** `src/modules/cobranca/{service,pagamentos,comprovantes}.ts`, `testes/integracao/cobranca/*`, `testes/apoio/fabricas.ts` (se usar Drizzle direto).

- [ ] **Step 1:** Converter. Número do comprovante: na mesma transação, lê `contadores` pelo `nome`, incrementa (cria com 1 se não existir), grava. Idempotência de pagamento continua pela restrição `pagamentos_chave_unica` (agora `ErroUnico`).
- [ ] **Step 2:** Run `npm run test:int -- cobranca` → PASS.
- [ ] **Step 3:** Ponto de commit.

### Task 9: hospedagens

**Files:** `src/modules/hospedagens/service.ts`, `testes/integracao/hospedagens/*`.

- [ ] **Step 1:** Converter.
- [ ] **Step 2:** Run `npm run test:int -- hospedagens` → PASS.
- [ ] **Step 3:** Ponto de commit.

### Task 10: relatorios + lgpd

**Files:** `src/modules/relatorios/{service,dashboard}.ts`, `src/modules/lgpd/service.ts`, `src/app/(painel)/admin/lgpd/page.tsx` (se usar Drizzle direto), `testes/integracao/{relatorios,lgpd}/*`.

- [ ] **Step 1:** Converter. Agrupamentos por dia usam `diaBrasil` como hoje; ocupação e diária média com os mesmos arredondamentos (confira cada `sql\`...\`` e reproduza a fórmula, incluindo `round`/divisão inteira).
- [ ] **Step 2:** Run `npm run test:int -- relatorios lgpd` → PASS.
- [ ] **Step 3:** Run `npm run test:int` (todos) → PASS.
- [ ] **Step 4:** Ponto de commit.

---

### Task 11: seed, demo e scripts

**Files:** `src/lib/db/{dados-homologacao,seed-homologacao,conferir-totais,resetar-demo}.ts`, `testes/integracao/demo/resetar.test.ts`, `testes/integracao/acesso/demo.test.ts`.

**Interfaces:** Consumes `db.esvaziar(exceto)`.

- [ ] **Step 1:** Converter o seed e o `conferir-totais`. `resetarDemo`: mantém as duas travas (DEMO=1; marca `MARCA_DADOS_DEMO` em `contadores` ou banco vazio), depois `db.esvaziar(["perfis", "perfil_permissoes", "usuarios", "hotel"])`, remove de `usuarios` os e-mails de `CONTAS_DEMO`, e chama `semear()`.
- [ ] **Step 2:** Run `npm run test:int -- demo` → PASS; `npm run seed:homologacao` e `npm run conferir:totais` rodam sem erro numa pasta vazia (`DADOS_DIR` temporária).
- [ ] **Step 3:** Ponto de commit.

---

### Task 12: remoção do Postgres, infra, CI, e2e e docs

**Files:**
- Delete: `src/lib/db/migrations/`, `src/lib/db/drizzle.config.ts`, `src/lib/db/migrar.ts`, `src/lib/db/migrar-cli.ts`, `infra/docker-compose.dev.yml`
- Modify: `package.json` (remover `drizzle-orm`, `drizzle-kit`, `postgres`, scripts `db:gerar`/`db:migrar`, `migrar-cli` do `build:scripts`), `package-lock.json` (via `npm uninstall`)
- Modify: `infra/docker-compose.prod.yml`, `infra/Dockerfile`, `infra/deploy.sh`, `infra/backup/*`
- Modify: `.github/workflows/ci.yml`, `.env.example`, `.gitignore`
- Modify: `testes/navegador/preparar.ts`, `testes/playwright.config.ts`
- Modify: `README.md`, `docs/operacao/{deploy,restauracao,homologacao}.md`

- [ ] **Step 1: Código e dependências** — apagar os arquivos; `npm uninstall drizzle-orm drizzle-kit postgres`; `.gitignore` + `dados/`; `.env.example`: troca `DATABASE_URL*` por `DADOS_DIR=dados`.
- [ ] **Step 2: E2E** — `playwright.config.ts`: `webServer.env = { DADOS_DIR: <tmpdir>/hotel-dados-e2e, DEMO: "1" }` e a mesma pasta para o processo do teste; `preparar.ts` só chama `limparBanco()`.
- [ ] **Step 3: Produção** — `docker-compose.prod.yml`: remove o serviço `db`, os `depends_on` dele e `DATABASE_URL`/`POSTGRES_PASSWORD`; volume `dados_hotel` montado em `/app/dados` em `app`, `demo` e `backup`; `DADOS_DIR: /app/dados`. `Dockerfile`: remove o `COPY` das migrations; `RUN mkdir -p /app/dados && chown node:node /app/dados` antes do `USER node`. `deploy.sh`: remove o passo de migrations.
- [ ] **Step 4: Backup** — `backup.sh`: no lugar do `pg_dump`, pega a trava com `set -o noclobber; until : > /dados/.trava; do sleep 0.2; done`, faz `tar czf` da pasta, `rm /dados/.trava`, e segue o fluxo atual (criptografa e envia). `restaurar.sh`: extrai o `.tar.gz` na pasta com o app parado. Ajustar `teste-backup.sh`/`teste-restauracao.sh` e o `Dockerfile` do backup (sai o cliente do Postgres).
- [ ] **Step 5: CI** — `ci.yml`: remove o serviço `postgres` e as `DATABASE_URL*`.
- [ ] **Step 6: Docs** — README e `docs/operacao/*`: Postgres/migrations/`pg_dump` → pasta `dados/`, `.tar.gz`.
- [ ] **Step 7: Verificação final**

Run: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:int`, `npm run test:e2e`
Expected: todos PASS. E `git grep -nE "drizzle|from \"postgres\"|DATABASE_URL|pg_dump" -- src testes infra .github` não encontra nada.

- [ ] **Step 8:** Ponto de commit.
