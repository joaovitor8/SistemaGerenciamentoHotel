# Fase 2: Cadastros. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a equipe cadastra hóspedes, categorias, quartos, tarifas e temporadas.

**Architecture:** módulos `hospedes`, `quartos` e `tarifas`, cada um com regras puras e serviço, mais as telas correspondentes.

**Tech Stack:** a da fase 1, mais a extensão `unaccent` do PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`.

- O cadastro aceita CPF ou passaporte e inclui os campos da FNRH.
- O documento é opcional no cadastro e obrigatório no check-in, porque reservas podem ser feitas por telefone.
- Ver o número completo do documento exige `hospedes.ver_documento` e fica auditado.
- Temporadas não podem se sobrepor. `inicio` e `fim` são ambos inclusivos.

## Review Focus

- CPF digitado com ou sem pontuação: é o mesmo CPF, e duplicado gera erro com link para o cadastro existente. (Tarefa 1)
- Hóspede estrangeiro só com passaporte: é aceito sem CPF. (Tarefa 1)
- Busca por "Joao" encontra "João", e busca por CPF sem pontuação encontra o hóspede. (Tarefa 1)
- Nova temporada começando no último dia de outra: é sobreposição, pois os dois lados são inclusivos. (Tarefa 3)
- Duas temporadas criadas ao mesmo tempo para o mesmo período: só uma é aceita. (Tarefa 3)

---

### Tarefa 1: Hóspedes

**Files:**
- Create: `src/modules/hospedes/schema.ts`, `src/modules/hospedes/rules.ts`, `src/modules/hospedes/service.ts`
- Modify: `testes/apoio/fabricas.ts`
- Test: `testes/unitarios/hospedes/rules.test.ts`, `testes/integracao/hospedes/service.test.ts`

**Interfaces:**
- Produces:
  - `validarCPF(texto: string): boolean`, `normalizarCPF(texto: string): string`, `mascararDocumento(doc: string): string`
  - `criarHospede(ator, dados): Promise<Hospede>`, `atualizarHospede(ator, id, dados)`
  - `obterHospede(ator, id, tx?): Promise<Hospede>`: documento sempre mascarado
  - `buscarHospedes(ator, { termo, pagina }): Promise<{ itens: Hospede[]; total: number }>`
  - `verDocumentoCompleto(ator, id): Promise<{ cpf: string | null; passaporte: string | null }>`
  - `hospedeTemDocumento(tx: Db, id: string): Promise<boolean>`
  - Campos: `nome`, `cpf?`, `passaporte?`, `nascimento?`, `nacionalidade`, `sexo?`, `profissao?`, `telefone?`, `email?`, `cep?`, `endereco?`, `cidade?`, `uf?`, `pais?`, `procedencia?`, `destino?`, `anonimizado_em?`
  - Fábrica `novoHospede(campos?)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(validarCPF('529.982.247-25')).toBe(true);
expect(validarCPF('111.111.111-11')).toBe(false);
expect(validarCPF('529.982.247-24')).toBe(false);
expect(normalizarCPF('529.982.247-25')).toBe('52998224725');
expect(mascararDocumento('52998224725')).toBe('***.982.247-**');
expect(mascararDocumento('AB123456')).toBe('****3456');

// integração
const a = atorCom('hospedes.ver', 'hospedes.editar', 'hospedes.ver_documento');
const h = await criarHospede(a, { nome: 'João Silva', nacionalidade: 'BR', cpf: '529.982.247-25' });
expect(h.cpf).toBe('***.982.247-**');
await expect(criarHospede(a, { nome: 'Outro', nacionalidade: 'BR', cpf: '52998224725' }))
  .rejects.toMatchObject({ codigo: 'CPF_DUPLICADO', link: `/hospedes/${h.id}` });
await expect(criarHospede(a, { nome: 'X', nacionalidade: 'BR', cpf: '111.111.111-11' }))
  .rejects.toBeInstanceOf(ErroValidacao);
await expect(criarHospede(a, { nome: 'Ann', nacionalidade: 'US', passaporte: 'AB123456' })).resolves.toBeDefined();
await expect(criarHospede(a, { nome: 'Por telefone', nacionalidade: 'BR' })).resolves.toBeDefined();
expect((await buscarHospedes(a, { termo: 'joao', pagina: 1 })).itens[0].id).toBe(h.id);
expect((await buscarHospedes(a, { termo: '52998224725', pagina: 1 })).itens[0].id).toBe(h.id);
expect((await verDocumentoCompleto(a, h.id)).cpf).toBe('52998224725');
expect(await ultimaAuditoria()).toMatchObject({ acao: 'hospede.ver_documento', entidadeId: h.id });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com índice único parcial em `cpf` e migration customizada `CREATE EXTENSION IF NOT EXISTS unaccent`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(hospedes): adiciona cadastro de hóspedes`).

### Tarefa 2: Categorias e quartos

**Files:**
- Create: `src/modules/quartos/schema.ts`, `src/modules/quartos/rules.ts`, `src/modules/quartos/service.ts`
- Modify: `testes/apoio/fabricas.ts`
- Test: `testes/unitarios/quartos/rules.test.ts`, `testes/integracao/quartos/service.test.ts`

**Interfaces:**
- Produces:
  - `type StatusQuarto = 'ocupado' | 'manutencao' | 'limpeza' | 'reservado' | 'disponivel'`
  - `statusDoQuarto(e: { hospedagemAtiva: boolean; bloqueioHoje: boolean; situacao: 'livre' | 'limpeza'; chegadaHoje: boolean }): StatusQuarto`
  - `salvarCategoria(ator, { id?, nome, capacidade, valorBase })`, `listarCategorias(ator, tx?)`
  - `salvarQuarto(ator, { id?, numero, categoriaId, ativo? })`, `listarQuartos(ator, tx?)`, `obterQuarto(tx: Db, id)`
  - `obterQuartoPorCodigo(ator, codigoQr)`
  - `marcarEmLimpeza(tx: Db, quartoId)`: interno, usado no check-out
  - `marcarLimpo(ator, quartoId)`, `marcarSujo(ator, quartoId)`
  - Fábricas `novaCategoria(campos?)`, `novoQuarto(campos?)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit: a prioridade da spec
const base = { hospedagemAtiva: false, bloqueioHoje: false, situacao: 'livre' as const, chegadaHoje: false };
expect(statusDoQuarto({ ...base, hospedagemAtiva: true, bloqueioHoje: true, situacao: 'limpeza' })).toBe('ocupado');
expect(statusDoQuarto({ ...base, bloqueioHoje: true, situacao: 'limpeza' })).toBe('manutencao');
expect(statusDoQuarto({ ...base, situacao: 'limpeza', chegadaHoje: true })).toBe('limpeza');
expect(statusDoQuarto({ ...base, chegadaHoje: true })).toBe('reservado');
expect(statusDoQuarto(base)).toBe('disponivel');

// integração
await expect(salvarQuarto(a, { numero: '12', categoriaId })).resolves.toBeDefined();
await expect(salvarQuarto(a, { numero: '12', categoriaId })).rejects.toMatchObject({ codigo: 'QUARTO_DUPLICADO' });
const q = await novoQuarto();
expect(q.codigoQr).toHaveLength(32); // 16 bytes aleatórios em hexadecimal
await expect(salvarCategoria(a, { nome: 'S', capacidade: 0, valorBase: 100 })).rejects.toBeInstanceOf(ErroValidacao);
await expect(salvarCategoria(a, { nome: 'S', capacidade: 2, valorBase: -1 })).rejects.toBeInstanceOf(ErroValidacao);
await marcarEmLimpeza(db, q.id);
await marcarLimpo(atorCom('quartos.alterar_limpeza'), q.id);
expect((await obterQuarto(db, q.id)).situacao).toBe('livre');
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(quartos): adiciona categorias e quartos`).

### Tarefa 3: Tarifas e temporadas

**Files:**
- Create: `src/modules/tarifas/schema.ts`, `src/modules/tarifas/rules.ts`, `src/modules/tarifas/service.ts`, migration customizada de exclusão
- Test: `testes/unitarios/tarifas/rules.test.ts`, `testes/integracao/tarifas/service.test.ts`

**Interfaces:**
- Consumes: `listarCategorias`, `novaCategoria`.
- Produces:
  - `valorDaNoite(data: DataISO, valorBase: number, temporadas: { inicio: DataISO; fim: DataISO; valor: number }[]): number`
  - `calcularNoites(tx: Db, categoriaId: string, entrada: DataISO, saida: DataISO): Promise<{ data: DataISO; valor: number }[]>`
  - `salvarTemporada(ator, { id?, nome, inicio, fim, valores: { categoriaId: string; valor: number }[] })`
  - `excluirTemporada(ator, id)`, `listarTemporadas(ator)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
const t = [{ inicio: '2026-12-20', fim: '2026-12-31', valor: 50000 }];
expect(valorDaNoite('2026-12-19', 30000, t)).toBe(30000);
expect(valorDaNoite('2026-12-20', 30000, t)).toBe(50000);
expect(valorDaNoite('2026-12-31', 30000, t)).toBe(50000);
expect(valorDaNoite('2027-01-01', 30000, t)).toBe(30000);

// integração: categoria sem valor na temporada usa o valor base
await salvarTemporada(a, { nome: 'Réveillon', inicio: '2026-12-20', fim: '2026-12-31',
  valores: [{ categoriaId: luxo.id, valor: 50000 }] });
const n = await calcularNoites(db, luxo.id, '2026-12-19', '2026-12-21');
expect(n).toEqual([{ data: '2026-12-19', valor: luxo.valorBase }, { data: '2026-12-20', valor: 50000 }]);
expect((await calcularNoites(db, simples.id, '2026-12-20', '2026-12-21'))[0].valor).toBe(simples.valorBase);

// sobreposição, incluindo o último dia e a corrida
await expect(salvarTemporada(a, { nome: 'B', inicio: '2026-12-31', fim: '2027-01-05', valores: [] }))
  .rejects.toMatchObject({ codigo: 'TEMPORADA_SOBREPOSTA' });
const r = await Promise.allSettled([
  salvarTemporada(a, { nome: 'C', inicio: '2027-03-01', fim: '2027-03-05', valores: [] }),
  salvarTemporada(a, { nome: 'D', inicio: '2027-03-03', fim: '2027-03-08', valores: [] }),
]);
expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
await expect(salvarTemporada(a, { nome: 'E', inicio: '2027-05-05', fim: '2027-05-01', valores: [] }))
  .rejects.toBeInstanceOf(ErroValidacao);
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com migration customizada `CREATE EXTENSION IF NOT EXISTS btree_gist` e `EXCLUDE USING gist (daterange(inicio, fim, '[]') WITH &&)`. O erro `23P01` (em `e.code` ou `e.cause?.code`) vira `TEMPORADA_SOBREPOSTA`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(tarifas): adiciona temporadas e cálculo de diárias`).

### Tarefa 4: Telas de cadastro

**Files:**
- Create: `src/app/(painel)/hospedes/*`, `src/app/(painel)/admin/categorias/*`, `src/app/(painel)/admin/quartos/*`, `src/app/(painel)/admin/tarifas/*`
- Modify: `src/ui/menu.ts`, `testes/navegador/ajuda.ts`
- Test: `testes/navegador/cadastros.spec.ts`

**Interfaces:**
- Consumes: serviços das Tarefas 1 a 3, `executarAcao`, `<CampoForm>`, `<AvisoResultado>`.
- Produces: rotas `/hospedes`, `/hospedes/[id]`, `/admin/categorias`, `/admin/quartos`, `/admin/tarifas`.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
test('cadastra hóspede, encontra pela busca e vê o documento só ao pedir', async ({ page }) => {
  /* preenche; lista mostra ***.982.247-**; botão "Ver documento" mostra o CPF completo */ });
test('CPF duplicado mostra erro com link para o cadastro existente', async ({ page }) => {});
test('recepção não vê o botão de documento sem a permissão', async ({ page }) => {});
test('cria categoria com valor "R$ 350,00", quarto e temporada', async ({ page }) => {
  /* a lista mostra R$ 350,00 */ });
test('formulário de hóspede utilizável em 360 px', async ({ page }) => {});
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:e2e`. Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com campos de valor usando `parseBRL` e o CPF enviado como digitado, pois o serviço normaliza.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ui): adiciona telas de cadastro`).
