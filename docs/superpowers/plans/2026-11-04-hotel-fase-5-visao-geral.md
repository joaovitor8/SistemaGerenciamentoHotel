# Fase 5: Visão geral. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dashboard, relatórios, QR Codes funcionando para hóspede e equipe, e ferramentas de LGPD.

**Architecture:** `relatorios` faz consultas somente de leitura sobre as tabelas dos outros módulos. A página pública é montada na rota, chamando `qrcode` e `cobranca`. O novo módulo `lgpd` orquestra `hospedes`, `reservas`, `hospedagens` e `cobranca`.

**Tech Stack:** a das fases anteriores.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`.

- A página do hóspede nunca mostra CPF, telefone ou endereço, e tem `noindex`.
- A senha do Wi-Fi só aparece durante a estadia.
- Datas de pagamento nos relatórios usam o dia em `America/Sao_Paulo`.
- Ocupação = noites vendidas ÷ (quartos ativos × dias do período). Diária média = soma dos valores das noites ÷ noites vendidas. Reservas `cancelada` e `nao_compareceu` ficam fora de ambas.

## Review Focus

- Token inválido, revogado ou expirado: mesma página "Link indisponível", sem indicar qual é o caso. (Tarefa 1)
- Período sem dados, ou hotel sem quartos: relatórios e dashboard mostram zero, nunca `NaN`. (Tarefa 2)
- Pagamento às 23h30 em Brasília: entra no dia certo, mesmo já sendo o dia seguinte em UTC. (Tarefa 2)
- CSV aberto no Excel em português: acentos e colunas corretos, e células iniciadas com `=` não viram fórmula. (Tarefa 2)
- Hóspede anonimizado: relatórios mantêm os totais, e os nomes aparecem como `Hóspede anonimizado`. (Tarefa 4)

---

### Tarefa 1: Páginas do QR Code

**Files:**
- Create: `src/lib/limite.ts`, `src/app/r/[token]/page.tsx`, `src/app/q/[codigo]/page.tsx`, `src/app/(painel)/admin/quartos/qrcodes/page.tsx`, `src/modules/qrcode/pagina.ts`
- Modify: `src/app/(painel)/reservas/[id]/page.tsx`
- Test: `testes/unitarios/lib/limite.test.ts`, `testes/unitarios/qrcode/pagina.test.ts`, `testes/navegador/qrcode.spec.ts`

**Interfaces:**
- Consumes: `resolverLink`, `obterHotel`, `obterQuartoPorCodigo`, `garantirLink`, `revogarLink`, `resumoDaConta`, `qrSvg`, `urlQuarto`.
- Produces:
  - `limitar(chave: string, max: number, janelaMs: number, agora?: number): boolean`
  - `montarPaginaHospede(e: { hotel: Hotel; reserva: {...}; conta: ResumoConta; itens: {...}[]; hoje: DataISO }): PaginaHospede`, função pura que aplica as regras de privacidade

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(limitar('ip', 2, 1000, 0)).toBe(true);
expect(limitar('ip', 2, 1000, 1)).toBe(true);
expect(limitar('ip', 2, 1000, 2)).toBe(false);
expect(limitar('ip', 2, 1000, 1001)).toBe(true);

const emEstadia = montarPaginaHospede({ ...base, reserva: { ...r, situacao: 'em_hospedagem', titularNome: 'João Vitor Silva', cpf: '52998224725', telefone: '11999999999', endereco: 'Rua X' } });
expect(emEstadia.primeiroNome).toBe('João');
expect(JSON.stringify(emEstadia)).not.toMatch(/Silva|52998224725|11999999999|Rua X/);
expect(emEstadia.wifi?.senha).toBe('wifi-secreta');
expect(montarPaginaHospede({ ...base, reserva: { ...r, situacao: 'confirmada' } }).wifi).toBeNull();
expect(montarPaginaHospede({ ...base, reserva: { ...r, situacao: 'concluida' } }).wifi).toBeNull();

// e2e
test('hóspede abre o link sem login', async ({ page }) => {
  /* vê primeiro nome, datas, quarto, itens, saldo; meta robots noindex */ });
test('link revogado e token inventado mostram a mesma página', async ({ page }) => {});
test('QR da porta sem login leva ao login e, após entrar, à ficha do quarto', async ({ page }) => {});
test('código de quarto inexistente, logado, mostra "não encontrado"', async ({ page }) => {});
test('folha de QR Codes lista todos os quartos ativos e tem versão de impressão', async ({ page }) => {});
test('ficha da reserva mostra e revoga o link', async ({ page }) => {});
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:unit` e `npm run test:e2e`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** `/r/[token]` limita a 60 requisições por minuto por IP (`X-Forwarded-For`) e define `robots: noindex`. `/q/[codigo]` redireciona ao login com `?voltar=` restrito a caminhos internos.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(qrcode): adiciona páginas do hóspede e da equipe`).

### Tarefa 2: Consultas de relatório e CSV

**Files:**
- Create: `src/modules/relatorios/service.ts`, `src/modules/relatorios/csv.ts`, `src/modules/relatorios/rules.ts`
- Test: `testes/unitarios/relatorios/rules.test.ts`, `testes/integracao/relatorios/service.test.ts`

**Interfaces:**
- Produces:
  - `taxaOcupacao(noitesVendidas: number, quartos: number, dias: number): number`, `diariaMedia(somaNoites: number, noitesVendidas: number): number`
  - `gerarCSV(colunas: { titulo: string; valor: (l: T) => string }[], linhas: T[]): string`
  - `relatorioReservas(ator, { de, ate, situacao? })`
  - `relatorioOcupacao(ator, { de, ate })`
  - `relatorioMovimentacoes(ator, { de, ate })`: entradas por forma, saídas por categoria, saldo
  - `relatorioParcelas(ator, { de, ate, situacao? })`
  - `relatorioTurnos(ator, { de, ate })`
  - Permissões: `relatorios.operacionais` em reservas e ocupação; `relatorios.financeiros` nos demais.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(taxaOcupacao(15, 10, 3)).toBe(0.5);
expect(taxaOcupacao(0, 0, 3)).toBe(0);
expect(diariaMedia(0, 0)).toBe(0);
const csv = gerarCSV([{ titulo: 'Nome', valor: (l) => l.n }, { titulo: 'Valor', valor: (l) => l.v }],
  [{ n: 'João; "Jr"', v: 'R$ 1,00' }, { n: '=SOMA(A1)', v: '' }]);
expect(csv.charCodeAt(0)).toBe(0xfeff);
expect(csv).toContain('Nome;Valor\r\n');
expect(csv).toContain('"João; ""Jr""";R$ 1,00');
expect(csv).toContain("'=SOMA(A1)");

// integração: 2 quartos, 1 reserva de 2 noites em período de 2 dias
const o = await relatorioOcupacao(g, { de: d1, ate: d2 });
expect(o).toMatchObject({ noitesVendidas: 2, taxa: 0.5, diariaMedia: 30000 });
// canceladas não contam
expect((await relatorioOcupacao(g, { de: d3, ate: d4 })).noitesVendidas).toBe(0);
// noites parcialmente dentro do período: só as que caem no intervalo
expect((await relatorioOcupacao(g, { de: d2, ate: d2 })).noitesVendidas).toBe(1);
// fuso: 02:30 UTC de 05/11 é 04/11 em Brasília
await forcarCriadoEm(p.id, '2026-11-05T02:30:00Z');
expect((await relatorioMovimentacoes(g, { de: '2026-11-04', ate: '2026-11-04' })).entradas.pix).toBe(p.valor);
expect((await relatorioMovimentacoes(g, { de: '2026-11-05', ate: '2026-11-05' })).entradas.pix).toBe(0);
// estornos abatem, despesas pagas saem, a pagar não
const m = await relatorioMovimentacoes(g, { de: d1, ate: d9 });
expect(m.saldo).toBe(pagos - estornos - despesasPagas);
// total do turno bate com o fechamento
expect((await relatorioTurnos(g, { de: d1, ate: d9 }))[0]).toMatchObject({ esperado, contado, diferenca });
// sem dados
expect(await relatorioOcupacao(g, { de: '2030-01-01', ate: '2030-01-02' })).toMatchObject({ noitesVendidas: 0, taxa: 0, diariaMedia: 0 });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar** com SQL via Drizzle. Fuso nas datas: `(criado_em AT TIME ZONE 'America/Sao_Paulo')::date`. Noites vêm de `reserva_noites`, unindo `reservas` para excluir as situações da restrição.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(relatorios): adiciona consultas e CSV`).

### Tarefa 3: Dashboard e telas de relatório

**Files:**
- Create: `src/modules/relatorios/dashboard.ts`, `src/app/(painel)/relatorios/*`, `src/app/(painel)/relatorios/[tipo]/csv/route.ts`, `src/ui/kpi.tsx`, `src/ui/barra-status.tsx`
- Modify: `src/app/(painel)/page.tsx`, `src/ui/menu.ts`
- Test: `testes/integracao/relatorios/dashboard.test.ts`, `testes/navegador/relatorios.spec.ts`

**Interfaces:**
- Produces: `dadosDashboard(ator, hoje?: DataISO): Promise<{ chegadas, saidas, saidasAtrasadas, ocupacaoHoje, quartosPorStatus, limpezasPendentes, receitaDia?, receitaMes?, saldosEmAberto?, parcelasPrevistas? }>`. Os campos financeiros só vêm com `relatorios.financeiros`.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// integração
const d = await dadosDashboard(atorCom('dashboard.ver', 'relatorios.financeiros'), hoje);
expect(d).toMatchObject({ limpezasPendentes: 1, receitaDia: 10000 });
expect(d.quartosPorStatus).toEqual({ ocupado: 1, manutencao: 0, limpeza: 1, reservado: 1, disponivel: 2 });
const semFin = await dadosDashboard(atorCom('dashboard.ver'), hoje);
expect(semFin.receitaDia).toBeUndefined();
expect((await dadosDashboard(atorCom('dashboard.ver', 'relatorios.financeiros'), hoje)).parcelasPrevistas).toBe(soma30Dias);

// e2e
test('dashboard mostra chegadas e saídas com links', async ({ page }) => {});
test('recepção não vê receita', async ({ page }) => {});
test('relatório filtra por período, exporta CSV e abre versão para impressão', async ({ page }) => {});
test('rota de CSV recusa quem não tem permissão', async ({ request }) => {});
test('dashboard sem rolagem horizontal em 360 px', async ({ page }) => {});
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com `saldosEmAberto` somando saldos positivos de reservas `em_hospedagem` e `concluida`, e `parcelasPrevistas` somando as pendentes dos próximos 30 dias. Estilo de impressão por `@media print`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ui): adiciona dashboard e telas de relatório`).

### Tarefa 4: LGPD

**Files:**
- Create: `src/modules/lgpd/service.ts`, `src/app/(painel)/admin/lgpd/*`
- Modify: `src/modules/hospedes/service.ts`, `src/modules/hospedagens/service.ts`, `src/modules/reservas/service.ts`, `src/modules/cobranca/comprovantes.ts`, `src/app/(painel)/hospedes/[id]/page.tsx`, `src/ui/menu.ts`
- Test: `testes/integracao/lgpd/service.test.ts`, `testes/navegador/lgpd.spec.ts`

**Interfaces:**
- Consumes: `resumoDaConta`, `obterHotel`, `revogarLink`.
- Produces:
  - `exportarHospede(ator, id): Promise<object>`
  - `anonimizarHospede(ator, id): Promise<void>`
  - `listarElegiveisAnonimizacao(ator, hoje?: DataISO)`
  - Internas: `apagarDadosPessoais(tx: Db, id)` em `hospedes`, `anonimizarAcompanhantes(tx: Db, titularId)` em `hospedagens`, `limparObservacoes(tx: Db, titularId)` em `reservas`, `anonimizarComprovantes(tx: Db, titularId)` em `cobranca`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const a = atorCom('hospedes.anonimizar', 'hospedes.ver', 'relatorios.financeiros');
// bloqueios
await expect(anonimizarHospede(a, comHospedagemAtiva.id)).rejects.toMatchObject({ codigo: 'HOSPEDAGEM_ATIVA' });
await expect(anonimizarHospede(a, comSaldo.id)).rejects.toMatchObject({ codigo: 'SALDO_EM_ABERTO' });
// efeito
const antes = await relatorioMovimentacoes(g, periodo);
await anonimizarHospede(a, h.id);
const depois = await obterHospede(atorCom('hospedes.ver'), h.id);
expect(depois.nome).toBe('Hóspede anonimizado');
expect(depois).toMatchObject({ cpf: null, passaporte: null, telefone: null, email: null, endereco: null, nascimento: null });
expect(await relatorioMovimentacoes(g, periodo)).toEqual(antes); // totais iguais
expect(await resolverLink(tokenDoHospede)).toBeNull();
expect(await acompanhantesDe(h.id)).toEqual([expect.objectContaining({ nome: 'Acompanhante anonimizado', documento: null })]);
expect((await obterComprovante(comprovanteDeH.id)).dados.hospede.nome).toBe('Hóspede anonimizado');
expect((await obterComprovante(comprovanteDeH.id)).dados.totais).toEqual(totaisOriginais);
expect((await obterReservaDireto(reservaDeH.id)).observacoes).toBeNull();
expect(await ultimaAuditoria()).toMatchObject({ acao: 'hospede.anonimizado', entidadeId: h.id });
expect(JSON.stringify(await ultimaAuditoria())).not.toContain('52998224725');
await expect(anonimizarHospede(a, h.id)).rejects.toMatchObject({ codigo: 'JA_ANONIMIZADO' });
// CPF liberado para novo cadastro
await expect(criarHospede(rec, { nome: 'Novo', nacionalidade: 'BR', cpf: '52998224725' })).resolves.toBeDefined();
// exportação traz documento completo e é auditada
expect((await exportarHospede(a2, h2.id)).hospede.cpf).toBe('52998224725');
expect(await ultimaAuditoria()).toMatchObject({ acao: 'hospede.exportado' });
// prazo de guarda de 5 anos, contados da última saída
const hoje = '2031-11-10';
const eleg = await listarElegiveisAnonimizacao(a, hoje);
expect(eleg.map((e) => e.id)).toContain(saiu20261104.id);
expect(eleg.map((e) => e.id)).not.toContain(saiu20261120.id);
expect(eleg.map((e) => e.id)).not.toContain(jaAnonimizado.id);
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar** em uma transação. A tela mostra confirmação antes de anonimizar, e nada é anonimizado de forma automática.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(lgpd): adiciona exportação e anonimização`).
