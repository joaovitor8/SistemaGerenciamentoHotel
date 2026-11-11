# Fase 4: Financeiro. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a equipe controla conta, pagamentos, parcelas, comprovantes, caixa e despesas, e o check-out passa a exigir saldo zero.

**Architecture:** o `caixa` é a base e registra movimentos de dinheiro sem conhecer pagamentos. A `cobranca` calcula a conta, grava pagamentos em transação e chama `caixa` e `qrcode`.

**Tech Stack:** a das fases anteriores, mais `@react-pdf/renderer` e `qrcode`.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`.

- `total = noites + extras − descontos`; `saldo = total − pagamentos líquidos de estornos`.
- Pagamento nunca é editado nem apagado. Estorno é um lançamento negativo com motivo.
- Crédito: de 1 a 12 parcelas, a cada 30 dias a partir do pagamento, com a diferença de centavos na primeira.
- A taxa da maquininha é gravada em pontos-base (2,99% = 299), e o líquido arredonda para o centavo mais próximo.
- O comprovante traz o aviso exato `Documento sem valor fiscal`, e a segunda via é marcada como `2ª via`.
- Um turno de caixa aberto por vez no hotel.

## Review Focus

- Duplo clique ou reenvio do formulário de pagamento: uma única linha, e a segunda chamada devolve o pagamento original. (Tarefa 3)
- Dois atendentes recebendo ao mesmo tempo além do saldo: um deles é recusado. (Tarefa 3)
- Valor zero, negativo ou maior que o saldo, e estornos repetidos que somam mais que o pago: são recusados. (Tarefas 3 e 4)
- Turno aberto de um dia para o outro: continua válido, e os movimentos seguem nele até o fechamento. (Tarefa 1)
- Hóspede renomeado depois da emissão: a segunda via mantém os dados originais. (Tarefa 6)

---

### Tarefa 1: Turnos de caixa

**Files:**
- Create: `src/modules/caixa/schema.ts`, `src/modules/caixa/rules.ts`, `src/modules/caixa/service.ts`
- Test: `testes/unitarios/caixa/rules.test.ts`, `testes/integracao/caixa/turnos.test.ts`

**Interfaces:**
- Produces:
  - `saldoEsperado(valorInicial: number, movimentos: { valor: number }[]): number`
  - `abrirTurno(ator, { valorInicial }): Promise<Turno>`
  - `turnoAberto(tx: Db): Promise<Turno | null>`
  - `registrarMovimento(tx: Db, m: { tipo: 'pagamento' | 'estorno' | 'despesa' | 'sangria' | 'reforco'; valor: number; motivo?: string; autorId: string }): Promise<{ turnoId: string }>`: `valor` com sinal. Sem turno aberto, lança `ErroNegocio('CAIXA_FECHADO', ...)`
  - `registrarSangria(ator, { valor, motivo })`, `registrarReforco(ator, { valor, motivo })`
  - `fecharTurno(ator, { turnoId, valorContado }): Promise<{ esperado: number; contado: number; diferenca: number }>`
  - `obterTurno(ator, id)`, `listarTurnos(ator, { de?, ate?, pagina })`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(saldoEsperado(10000, [{ valor: 5000 }, { valor: -2000 }])).toBe(13000);

// integração
const t = await abrirTurno(rec, { valorInicial: 10000 });
await expect(abrirTurno(rec, { valorInicial: 0 })).rejects.toMatchObject({ codigo: 'TURNO_JA_ABERTO' });
const r = await Promise.allSettled([abrirTurno(rec2, { valorInicial: 1 }), abrirTurno(rec2, { valorInicial: 2 })]); // após fechar t
expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
await expect(registrarSangria(rec, { valor: 100, motivo: '' })).rejects.toBeInstanceOf(ErroValidacao);
await registrarSangria(rec, { valor: 2000, motivo: 'cofre' });
await registrarReforco(rec, { valor: 500, motivo: 'troco' });
await registrarMovimento(db, { tipo: 'pagamento', valor: 3000, autorId: rec.usuarioId });
// fechamento grava esperado, contado e diferença, inclusive negativa
expect(await fecharTurno(rec, { turnoId: t.id, valorContado: 11000 })).toEqual({ esperado: 11500, contado: 11000, diferenca: -500 });
expect(await ultimaAuditoria()).toMatchObject({ acao: 'caixa.fechamento', entidadeId: t.id });
// turno fechado é imutável
await expect(fecharTurno(gerente, { turnoId: t.id, valorContado: 0 })).rejects.toMatchObject({ codigo: 'TURNO_FECHADO' });
await expect(registrarMovimento(db, { tipo: 'pagamento', valor: 1, autorId: rec.usuarioId })).rejects.toMatchObject({ codigo: 'CAIXA_FECHADO' });
// só quem abriu fecha, ou quem tem caixa.fechar_qualquer
await expect(fecharTurno(outroOperador, { turnoId: t2.id, valorContado: 0 })).rejects.toBeInstanceOf(ErroPermissao);
// aberto ontem continua válido
await forcarAberturaEm(t3.id, ontem);
await expect(registrarMovimento(db, { tipo: 'pagamento', valor: 1, autorId: rec.usuarioId })).resolves.toMatchObject({ turnoId: t3.id });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com índice único parcial `ON caixa_turnos ((true)) WHERE fechado_em IS NULL` em migration customizada. `registrarMovimento` e `fecharTurno` fazem `SELECT ... FOR UPDATE` no turno.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(caixa): adiciona turnos e movimentos`).

### Tarefa 2: Despesas e conta

**Files:**
- Create: `src/modules/caixa/despesas.ts`, `src/modules/cobranca/schema.ts`, `src/modules/cobranca/rules.ts`, `src/modules/cobranca/service.ts`
- Modify: `src/modules/caixa/schema.ts`
- Test: `testes/integracao/caixa/despesas.test.ts`, `testes/unitarios/cobranca/rules.test.ts`, `testes/integracao/cobranca/conta.test.ts`

**Interfaces:**
- Consumes: `registrarMovimento`, `obterNoites`.
- Produces:
  - `salvarCategoriaDespesa(ator, { id?, nome })`, `listarCategoriasDespesa(ator)`
  - `criarDespesa(ator, { categoriaId, descricao, valor, data, situacao: 'a_pagar' | 'paga', forma?, doCaixa? })`
  - `pagarDespesa(ator, { id, forma, doCaixa: boolean })`
  - `listarDespesas(ator, { de?, ate?, situacao?, pagina })`
  - `calcularConta(e: { noites: { valor: number }[]; lancamentos: { tipo: 'extra' | 'desconto'; valor: number }[]; pagamentos: { valor: number }[] }): ResumoConta`
  - `ResumoConta = { noites: number; extras: number; descontos: number; total: number; pago: number; saldo: number }`
  - `resumoDaConta(tx: Db, reservaId): Promise<ResumoConta>`
  - `obterConta(ator, reservaId): Promise<ResumoConta & { itens, pagamentos }>`
  - `lancarExtra(ator, { reservaId, descricao, valor })`, `concederDesconto(ator, { reservaId, descricao, valor })`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(calcularConta({ noites: [{ valor: 30000 }, { valor: 30000 }],
  lancamentos: [{ tipo: 'extra', valor: 5000 }, { tipo: 'desconto', valor: 1000 }],
  pagamentos: [{ valor: 20000 }, { valor: -5000 }] }))
  .toEqual({ noites: 60000, extras: 5000, descontos: 1000, total: 64000, pago: 15000, saldo: 49000 });

// conta
await lancarExtra(rec, { reservaId, descricao: 'Frigobar', valor: 1500 });
expect((await resumoDaConta(db, reservaId)).extras).toBe(1500);
await expect(concederDesconto(rec, { reservaId, descricao: 'x', valor: 1 })).rejects.toBeInstanceOf(ErroPermissao);
await concederDesconto(ger, { reservaId, descricao: 'fidelidade', valor: 1000 });
expect(await ultimaAuditoria()).toMatchObject({ acao: 'conta.desconto' });
await expect(concederDesconto(ger, { reservaId, descricao: 'x', valor: 99999999 })).rejects.toMatchObject({ codigo: 'DESCONTO_MAIOR_QUE_TOTAL' });
await expect(lancarExtra(rec, { reservaId, descricao: 'x', valor: 0 })).rejects.toBeInstanceOf(ErroValidacao);

// despesas
const d = await criarDespesa(fin, { categoriaId, descricao: 'Luz', valor: 20000, data: hoje, situacao: 'a_pagar' });
await expect(pagarDespesa(fin, { id: d.id, forma: 'dinheiro', doCaixa: true })).rejects.toMatchObject({ codigo: 'CAIXA_FECHADO' });
const t = await abrirTurno(fin, { valorInicial: 50000 });
await pagarDespesa(fin, { id: d.id, forma: 'dinheiro', doCaixa: true });
expect((await fecharTurno(fin, { turnoId: t.id, valorContado: 30000 })).esperado).toBe(30000);
await expect(pagarDespesa(fin, { id: d.id, forma: 'pix', doCaixa: false })).rejects.toMatchObject({ codigo: 'DESPESA_JA_PAGA' });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Criar `pagamentos` nesta tarefa, para `resumoDaConta` compilar.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(cobranca): adiciona conta e despesas`).

### Tarefa 3: Pagamentos e parcelas

**Files:**
- Create: `src/modules/cobranca/pagamentos.ts`
- Modify: `src/modules/cobranca/schema.ts`, `src/modules/cobranca/rules.ts`, `testes/apoio/fabricas.ts`
- Test: `testes/unitarios/cobranca/parcelas.test.ts`, `testes/integracao/cobranca/pagamentos.test.ts`

**Interfaces:**
- Consumes: `resumoDaConta`, `registrarMovimento`, `turnoAberto`.
- Produces:
  - `gerarParcelas(e: { valor: number; quantidade: number; taxaBp?: number; dataPagamento: DataISO }): { numero: number; bruto: number; liquido: number; prevista: DataISO }[]`
  - `registrarPagamento(ator, { reservaId, forma: 'dinheiro' | 'pix' | 'cartao_debito' | 'cartao_credito', valor, autorizacao?, parcelas?, taxaBp?, chaveIdempotencia: string }, tx?): Promise<Pagamento>`
  - `listarParcelas(ator, { situacao?, de?, ate?, pagina })`
  - `baixarParcelas(ator, { ids: string[], recebidaEm: DataISO })`
  - Fábrica `novoPagamento(campos?)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(gerarParcelas({ valor: 10000, quantidade: 3, taxaBp: 299, dataPagamento: '2026-11-04' })).toEqual([
  { numero: 1, bruto: 3334, liquido: 3234, prevista: '2026-12-04' },
  { numero: 2, bruto: 3333, liquido: 3233, prevista: '2027-01-03' },
  { numero: 3, bruto: 3333, liquido: 3233, prevista: '2027-02-02' },
]);
expect(gerarParcelas({ valor: 10000, quantidade: 1, dataPagamento: '2026-11-04' })[0].liquido).toBe(10000);

// integração
const p = await registrarPagamento(rec, { reservaId, forma: 'pix', valor: 1000, chaveIdempotencia: 'k1' });
const repetido = await registrarPagamento(rec, { reservaId, forma: 'pix', valor: 1000, chaveIdempotencia: 'k1' });
expect(repetido.id).toBe(p.id);
expect((await resumoDaConta(db, reservaId)).pago).toBe(1000);
// limites
await expect(registrarPagamento(rec, { ...b, valor: 0 })).rejects.toBeInstanceOf(ErroValidacao);
await expect(registrarPagamento(rec, { ...b, valor: -1 })).rejects.toBeInstanceOf(ErroValidacao);
await expect(registrarPagamento(rec, { ...b, valor: saldo + 1 })).rejects.toMatchObject({ codigo: 'VALOR_MAIOR_QUE_SALDO' });
await expect(registrarPagamento(rec, { ...b, forma: 'cartao_credito', valor: 100, parcelas: 13 })).rejects.toBeInstanceOf(ErroValidacao);
// corrida: saldo de 100, dois pagamentos de 100
const r = await Promise.allSettled(['a', 'b'].map((k) => registrarPagamento(rec, { reservaId: r2, forma: 'pix', valor: 10000, chaveIdempotencia: k })));
expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
// dinheiro exige turno e vira movimento; PIX apenas se vincula
await expect(registrarPagamento(rec, { ...b, forma: 'dinheiro', valor: 100 })).rejects.toMatchObject({ codigo: 'CAIXA_FECHADO' });
const t = await abrirTurno(rec, { valorInicial: 0 });
const din = await registrarPagamento(rec, { ...b, forma: 'dinheiro', valor: 100, chaveIdempotencia: 'k2' });
expect(din.turnoId).toBe(t.id);
const pix = await registrarPagamento(rec, { ...b, forma: 'pix', valor: 100, chaveIdempotencia: 'k3' });
expect(pix.turnoId).toBe(t.id);
expect((await fecharTurno(rec, { turnoId: t.id, valorContado: 100 })).esperado).toBe(100);
// crédito quita a conta e gera parcelas; baixa em lote
const c = await registrarPagamento(rec, { reservaId: r3, forma: 'cartao_credito', valor: 10000, parcelas: 2, chaveIdempotencia: 'k4' });
const { itens } = await listarParcelas(fin, { situacao: 'pendente', pagina: 1 });
await baixarParcelas(fin, { ids: itens.map((i) => i.id), recebidaEm: hoje });
expect((await listarParcelas(fin, { situacao: 'pendente', pagina: 1 })).itens).toHaveLength(0);
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, em uma transação: `travarReserva`, procurar a chave de idempotência, calcular o saldo, inserir. Índice único em `(reserva_id, chave_idempotencia)`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(cobranca): adiciona pagamentos e parcelas`).

### Tarefa 4: Estornos e check-out com saldo

**Files:**
- Modify: `src/modules/cobranca/pagamentos.ts`, `src/modules/hospedagens/service.ts`
- Test: `testes/integracao/cobranca/estornos.test.ts`, `testes/integracao/hospedagens/saldo.test.ts`

**Interfaces:**
- Produces: `estornarPagamento(ator, { pagamentoId, valor?, motivo, chaveIdempotencia }, tx?): Promise<Pagamento>`. Sem `valor`, estorna todo o restante.
- Modifies: `fazerCheckout` passa a chamar `resumoDaConta`.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const p = await novoPagamento({ forma: 'pix', valor: 10000 });
await estornarPagamento(ger, { pagamentoId: p.id, valor: 3000, motivo: 'erro', chaveIdempotencia: 'e1' });
await estornarPagamento(ger, { pagamentoId: p.id, valor: 3000, motivo: 'erro', chaveIdempotencia: 'e2' });
await expect(estornarPagamento(ger, { pagamentoId: p.id, valor: 4001, motivo: 'x', chaveIdempotencia: 'e3' })).rejects.toMatchObject({ codigo: 'ESTORNO_MAIOR_QUE_PAGO' });
await expect(estornarPagamento(ger, { pagamentoId: p.id, motivo: '', chaveIdempotencia: 'e4' })).rejects.toBeInstanceOf(ErroValidacao);
expect((await resumoDaConta(db, p.reservaId)).pago).toBe(4000);
expect(await ultimaAuditoria()).toMatchObject({ acao: 'pagamento.estorno' });
// o pagamento original fica intacto
expect((await obterPagamento(p.id)).valor).toBe(10000);
// estorno em dinheiro sai do caixa, e exige turno aberto
const din = await novoPagamento({ forma: 'dinheiro', valor: 5000 }); // turno t aberto antes
await estornarPagamento(ger, { pagamentoId: din.id, motivo: 'x', chaveIdempotencia: 'e5' });
expect((await fecharTurno(ger, { turnoId: t.id, valorContado: 0 })).esperado).toBe(0);
await expect(estornarPagamento(ger, { pagamentoId: din2.id, motivo: 'x', chaveIdempotencia: 'e6' })).rejects.toMatchObject({ codigo: 'CAIXA_FECHADO' });
// crédito: só total; cancela pendentes; recebidas ficam no histórico
await baixarParcelas(fin, { ids: [parcela1.id], recebidaEm: hoje });
await expect(estornarPagamento(ger, { pagamentoId: cred.id, valor: 100, motivo: 'x', chaveIdempotencia: 'e7' })).rejects.toMatchObject({ codigo: 'ESTORNO_PARCIAL_CREDITO' });
await estornarPagamento(ger, { pagamentoId: cred.id, motivo: 'x', chaveIdempotencia: 'e8' });
expect((await obterParcela(parcela2.id)).situacao).toBe('cancelada');
expect((await obterParcela(parcela1.id)).situacao).toBe('recebida');

// check-out
await expect(fazerCheckout(rec, { hospedagemId: h.id })).rejects.toMatchObject({ codigo: 'SALDO_PENDENTE' });
await fazerCheckout(atorCom('hospedagens.checkout', 'hospedagens.checkout_com_saldo'), { hospedagemId: h.id });
expect(await ultimaAuditoria()).toMatchObject({ acao: 'hospedagem.checkout_com_saldo' });
expect((await resumoDaConta(db, h.reservaId)).saldo).toBeGreaterThan(0); // continua a receber
// saldo negativo também bloqueia
await expect(fazerCheckout(rec, { hospedagemId: hCredito.id })).rejects.toMatchObject({ codigo: 'SALDO_A_DEVOLVER' });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Estorno é uma linha em `pagamentos` com `valor` negativo e `estorno_de_id`. O check-out calcula a saída antecipada antes de consultar o saldo, porque noites removidas mudam o total.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(cobranca): adiciona estornos e exige saldo no check-out`).

### Tarefa 5: Links do hóspede e QR Code

**Files:**
- Create: `src/modules/qrcode/schema.ts`, `src/modules/qrcode/rules.ts`, `src/modules/qrcode/service.ts`
- Test: `testes/unitarios/qrcode/rules.test.ts`, `testes/integracao/qrcode/service.test.ts`

**Interfaces:**
- Consumes: `encerramentoDaReserva`.
- Produces:
  - `linkValido(l: { revogadoEm: Date | null; encerradaEm: Date | null }, agora: Date): boolean`
  - `garantirLink(tx: Db, reservaId): Promise<{ token: string }>`
  - `resolverLink(token: string, agora?: Date): Promise<{ reservaId: string } | null>`
  - `revogarLink(ator, reservaId, tx?)`: o próximo `garantirLink` cria outro token
  - `qrSvg(url: string): Promise<string>`, `qrDataUrl(url: string): Promise<string>`
  - `urlHospede(token: string): string`, `urlQuarto(codigo: string): string`, a partir de `APP_URL`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit: 30 dias após o encerramento
const enc = new Date('2026-11-01T12:00:00Z');
expect(linkValido({ revogadoEm: null, encerradaEm: null }, new Date('2030-01-01'))).toBe(true);
expect(linkValido({ revogadoEm: null, encerradaEm: enc }, new Date('2026-12-01T11:59:00Z'))).toBe(true);
expect(linkValido({ revogadoEm: null, encerradaEm: enc }, new Date('2026-12-01T12:01:00Z'))).toBe(false);
expect(linkValido({ revogadoEm: enc, encerradaEm: null }, new Date('2026-11-02'))).toBe(false);

// integração
const { token } = await garantirLink(db, r.id);
expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 256 bits
expect((await garantirLink(db, r.id)).token).toBe(token);
expect((await resolverLink(token))?.reservaId).toBe(r.id);
expect(await resolverLink('invalido')).toBeNull();
await revogarLink(atorCom('links.revogar'), r.id);
expect(await resolverLink(token)).toBeNull();
expect((await garantirLink(db, r.id)).token).not.toBe(token);
expect(await ultimaAuditoria()).toMatchObject({ acao: 'link.revogado' });
expect(await qrSvg('https://x/r/abc')).toContain('<svg');
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com índice único parcial em `reserva_id WHERE revogado_em IS NULL`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(qrcode): adiciona links do hóspede`).

### Tarefa 6: Comprovantes

**Files:**
- Create: `src/modules/cobranca/comprovantes.ts`, `src/modules/cobranca/comprovante-pdf.tsx`, `src/app/(painel)/comprovantes/[id]/pdf/route.ts`
- Modify: `src/modules/cobranca/schema.ts`
- Test: `testes/unitarios/cobranca/comprovante.test.ts`, `testes/integracao/cobranca/comprovantes.test.ts`

**Interfaces:**
- Consumes: `garantirLink`, `urlHospede`, `qrDataUrl`, `obterHotel`, `obterConta`.
- Produces:
  - `emitirComprovante(ator, { tipo: 'pagamento' | 'extrato_fechamento', reservaId, pagamentoId? }, tx?): Promise<Comprovante>`
  - `baixarComprovante(ator, id): Promise<{ pdf: Buffer; nomeArquivo: string }>`
  - `montarConteudo(dados: DadosComprovante, segundaVia: boolean): ConteudoComprovante`, função pura

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
const c = montarConteudo(dados, false);
expect(c.aviso).toBe('Documento sem valor fiscal');
expect(c.titulo).not.toContain('2ª via');
expect(montarConteudo(dados, true).titulo).toContain('2ª via');
expect(c.linhasTotais).toContainEqual({ rotulo: 'Saldo', valor: 'R$ 0,00' });

// integração
const a = await emitirComprovante(rec, { tipo: 'pagamento', reservaId, pagamentoId });
const b = await emitirComprovante(rec, { tipo: 'extrato_fechamento', reservaId });
expect(b.numero).toBe(a.numero + 1);
// número não pula após falha
await expect(emitirComprovante(rec, { tipo: 'pagamento', reservaId, pagamentoId: 'inexistente' })).rejects.toBeDefined();
expect((await emitirComprovante(rec, { tipo: 'extrato_fechamento', reservaId })).numero).toBe(b.numero + 1);
// segunda via usa os dados gravados
await atualizarHospede(recH, titularId, { nome: 'Nome Novo' });
const primeira = await baixarComprovante(rec, a.id);
expect(primeira.pdf.subarray(0, 4).toString()).toBe('%PDF');
expect((await obterComprovante(a.id)).dados.hospede.nome).toBe('Nome Antigo');
expect((await obterComprovante(a.id)).impressoes).toBe(1);
await baixarComprovante(rec, a.id);
expect((await obterComprovante(a.id)).impressoes).toBe(2); // a partir daqui, marcado como 2ª via
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** A numeração usa `UPDATE contadores SET valor = valor + 1 WHERE nome = 'comprovante' RETURNING valor` na mesma transação. Os dados vão para `dados jsonb` no momento da emissão, e o CPF é mascarado. A rota do PDF valida a sessão e a permissão `comprovantes.emitir`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(cobranca): adiciona comprovantes em PDF`).

### Tarefa 7: Telas financeiras

**Files:**
- Create: `src/app/(painel)/financeiro/parcelas/*`, `src/app/(painel)/financeiro/despesas/*`, `src/app/(painel)/financeiro/caixa/*`, `src/app/(painel)/reservas/[id]/conta/*`
- Modify: `src/app/(painel)/reservas/[id]/page.tsx`, `src/ui/menu.ts`
- Test: `testes/navegador/financeiro.spec.ts`

**Interfaces:**
- Consumes: serviços das Tarefas 1 a 6.
- Produces: rotas `/financeiro/parcelas`, `/financeiro/despesas`, `/financeiro/caixa`.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
test('ciclo completo: reserva, sinal, check-in, extra, pagamento misto, check-out e comprovante', async ({ page }) => {
  /* saldo atualiza a cada passo; check-out recusado com saldo; quitado, conclui; PDF baixa com %PDF */ });
test('duplo clique em Registrar pagamento lança uma vez', async ({ page }) => {
  /* page.dblclick no botão; a lista mostra uma linha */ });
test('tela calcula o troco em dinheiro e registra o valor da conta', async ({ page }) => {
  /* saldo 80,00, recebido 100,00, troco R$ 20,00; pagamento de R$ 80,00 */ });
test('crédito 3x mostra as parcelas e a baixa em lote zera as pendentes', async ({ page }) => {});
test('abre caixa, faz sangria, fecha com diferença', async ({ page }) => {});
test('recepção não vê estorno; gerente estorna com motivo', async ({ page }) => {});
test('formulário de pagamento utilizável em 360 px', async ({ page }) => {});
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:e2e`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O formulário de pagamento gera `chaveIdempotencia` com `crypto.randomUUID()` ao abrir e a renova só após sucesso.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ui): adiciona telas financeiras`).
