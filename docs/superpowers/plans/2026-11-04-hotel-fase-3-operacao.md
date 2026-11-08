# Fase 3: Operação. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a recepção cria reservas no mapa, faz check-in e check-out, e todos veem o status correto dos quartos.

**Architecture:** módulo `reservas` com a tabela `alocacoes` protegida por restrição de exclusão, e módulo `hospedagens`, que orquestra `reservas` e `quartos` em transações.

**Tech Stack:** a das fases anteriores.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`.

- Situações da reserva: `pendente → confirmada → em_hospedagem → concluida`, com saídas para `cancelada` e `nao_compareceu`.
- O período inclui a entrada e exclui a saída.
- O valor de cada noite é gravado na criação. Alterar datas calcula só as noites novas e remove as que saíram. Trocar de quarto mantém os valores.
- A exigência de saldo zero no check-out entra na fase 4. Nesta fase, o check-out não consulta saldo.

## Review Focus

- Saída igual ou anterior à entrada, e reserva criada com entrada no passado: são recusadas. (Tarefa 2)
- Número de hóspedes acima da capacidade da categoria: é recusado, inclusive ao trocar de quarto. (Tarefas 2 e 3)
- Duas abas fazendo check-in da mesma reserva: a segunda recebe erro de situação, sem hospedagem duplicada. (Tarefa 4)
- Check-out no mesmo dia do check-in: a conta mantém ao menos uma noite. (Tarefa 5)
- Quarto ou categoria desativado com reservas futuras: é recusado, e a mensagem lista a reserva. (Tarefa 3)

---

### Tarefa 1: Alocações e prevenção de venda dupla

**Files:**
- Create: `src/modules/reservas/schema.ts`, `src/modules/reservas/alocacoes.ts`, migration customizada de exclusão
- Test: `testes/integracao/reservas/alocacoes.test.ts`

**Interfaces:**
- Consumes: `novoQuarto`.
- Produces (internas ao módulo `reservas`):
  - `alocar(tx: Db, a: { quartoId, entrada, saida, tipo: 'reserva' | 'bloqueio', motivo? }): Promise<{ id: string }>`
  - `moverAlocacao(tx: Db, id, novo: { quartoId, entrada, saida }): Promise<void>`
  - `desativarAlocacao(tx: Db, id): Promise<void>`
  - Conflito lança `ErroNegocio` com `codigo: 'QUARTO_INDISPONIVEL'` e `link` para a reserva em conflito, quando conhecida.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const q = await novoQuarto();
await alocar(db, { quartoId: q.id, entrada: '2026-11-10', saida: '2026-11-12', tipo: 'reserva' });
// mesmo dia: saída de um, entrada de outro
await expect(alocar(db, { quartoId: q.id, entrada: '2026-11-12', saida: '2026-11-13', tipo: 'reserva' })).resolves.toBeDefined();
await expect(alocar(db, { quartoId: q.id, entrada: '2026-11-08', saida: '2026-11-10', tipo: 'reserva' })).resolves.toBeDefined();
// sobreposição
await expect(alocar(db, { quartoId: q.id, entrada: '2026-11-11', saida: '2026-11-12', tipo: 'reserva' }))
  .rejects.toMatchObject({ codigo: 'QUARTO_INDISPONIVEL' });
// bloqueio conflita com reserva
await expect(alocar(db, { quartoId: q.id, entrada: '2026-11-11', saida: '2026-11-12', tipo: 'bloqueio' }))
  .rejects.toMatchObject({ codigo: 'QUARTO_INDISPONIVEL' });
// corrida real, conexões separadas
const r = await Promise.allSettled(Array.from({ length: 10 }, () =>
  db.transaction((tx) => alocar(tx, { quartoId: q.id, entrada: '2026-12-01', saida: '2026-12-03', tipo: 'reserva' }))));
expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
expect(r.filter((x) => x.status === 'rejected').every((x) => x.reason.codigo === 'QUARTO_INDISPONIVEL')).toBe(true);
// desativar libera
await desativarAlocacao(db, id);
await expect(alocar(db, /* mesmo período */)).resolves.toBeDefined();
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Colunas `entrada` e `saida`, com a restrição das convenções em migration customizada. `alocar` primeiro consulta o conflito, para compor a mensagem com número do quarto e datas. Depois insere, e o erro `23P01` (em `e.code` ou `e.cause?.code`) vira o mesmo `QUARTO_INDISPONIVEL`, sem link.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(reservas): adiciona alocações com restrição de exclusão`).

### Tarefa 2: Criar e consultar reservas

**Files:**
- Create: `src/modules/reservas/rules.ts`, `src/modules/reservas/service.ts`
- Modify: `src/modules/reservas/schema.ts`, `testes/apoio/fabricas.ts`
- Test: `testes/unitarios/reservas/rules.test.ts`, `testes/integracao/reservas/service.test.ts`

**Interfaces:**
- Consumes: `calcularNoites`, `obterQuarto`, `alocar`, `hojeBrasil`.
- Produces:
  - `type SituacaoReserva = 'pendente' | 'confirmada' | 'em_hospedagem' | 'concluida' | 'cancelada' | 'nao_compareceu'`
  - `transicaoValida(de: SituacaoReserva, para: SituacaoReserva): boolean`
  - `criarReserva(ator, { titularId, quartoId, entrada, saida, numeroHospedes, situacao: 'pendente' | 'confirmada', observacoes? }, tx?): Promise<Reserva>`
  - `confirmarReserva(ator, id)`
  - `obterReserva(ator, id, tx?): Promise<ReservaDetalhada>` (com titular, quarto, noites)
  - `listarReservas(ator, { situacao?, de?, ate?, termo?, pagina })`
  - `mapaReservas(ator, inicio: DataISO, fim: DataISO): Promise<{ quartos: LinhaMapa[] }>`
  - `obterNoites(tx: Db, reservaId): Promise<{ data: DataISO; valor: number }[]>`
  - Tabelas `reservas` (com `encerrada_em timestamptz`, `alocacao_id`, `numero_hospedes`) e `reserva_noites`.
  - Fábrica `novaReserva(campos?)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(transicaoValida('pendente', 'confirmada')).toBe(true);
expect(transicaoValida('confirmada', 'em_hospedagem')).toBe(true);
expect(transicaoValida('pendente', 'em_hospedagem')).toBe(true); // chegou sem confirmar
expect(transicaoValida('concluida', 'cancelada')).toBe(false);
expect(transicaoValida('em_hospedagem', 'cancelada')).toBe(false);

// integração
const r = await criarReserva(a, { titularId, quartoId, entrada: amanha, saida: depois, numeroHospedes: 2, situacao: 'pendente' });
expect((await obterNoites(db, r.id)).length).toBe(1);
// o preço gravado não muda com a tabela
await salvarCategoria(admin, { ...categoria, valorBase: 99999 });
expect((await obterNoites(db, r.id))[0].valor).toBe(categoria.valorBase);
// entradas inválidas
await expect(criarReserva(a, { ...base, entrada: amanha, saida: amanha })).rejects.toBeInstanceOf(ErroValidacao);
await expect(criarReserva(a, { ...base, entrada: ontem, saida: amanha })).rejects.toMatchObject({ codigo: 'ENTRADA_NO_PASSADO' });
await expect(criarReserva(a, { ...base, numeroHospedes: 99 })).rejects.toMatchObject({ codigo: 'CAPACIDADE_EXCEDIDA' });
// conflito desfaz tudo
const antes = await contarReservas();
await expect(criarReserva(a, /* quarto e período ocupados */)).rejects.toMatchObject({ codigo: 'QUARTO_INDISPONIVEL' });
expect(await contarReservas()).toBe(antes);
// mapa
const m = await mapaReservas(a, amanha, adicionarDias(amanha, 7));
expect(m.quartos.find((l) => l.quartoId === quartoId)!.blocos[0]).toMatchObject({ tipo: 'reserva', reservaId: r.id, entrada: amanha });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com `criarReserva` em transação. O mapa inclui reservas ativas e bloqueios que tocam o intervalo.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(reservas): adiciona criação de reservas e mapa`).

### Tarefa 3: Alterar, cancelar e bloquear

**Files:**
- Modify: `src/modules/reservas/service.ts`, `src/modules/quartos/service.ts`, `src/app/(painel)/admin/quartos/actions.ts`
- Test: `testes/integracao/reservas/alteracoes.test.ts`

**Interfaces:**
- Produces:
  - `alterarDatas(ator, { reservaId, entrada, saida }, tx?)`
  - `trocarQuarto(ator, { reservaId, quartoId }, tx?)`
  - `ajustarValorNoite(ator, { reservaId, data, valor, motivo })`
  - `cancelarReserva(ator, { reservaId, motivo })`
  - `marcarNaoCompareceu(ator, reservaId)`
  - `criarBloqueio(ator, { quartoId, inicio, fim, motivo })`, `encerrarBloqueio(ator, id)`
  - `alocacoesFuturas(tx: Db, filtro: { quartoId } | { categoriaId }): Promise<{ reservaId: string; entrada: DataISO }[]>`
  - `marcarEmHospedagem(tx: Db, id)`, `marcarConcluida(tx: Db, id)`, `encurtarEstadia(tx: Db, id, novaSaida: DataISO, manterNoites: boolean)`: internas, usadas em `hospedagens`
  - `travarReserva(tx: Db, id): Promise<void>`: `SELECT ... FOR UPDATE`, usada em `hospedagens` e `cobranca`
  - `encerramentoDaReserva(tx: Db, id): Promise<Date | null>`: usada em `qrcode`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// quarto com reserva futura não é desativado (ação de servidor)
expect(await alocacoesFuturas(db, { quartoId })).toEqual([{ reservaId: r.id, entrada: dia1 }]);
expect(await desativarQuartoAcao(quartoId)).toMatchObject({ ok: false, mensagem: expect.stringContaining('reserva') });
// datas: mantém noites existentes, calcula as novas, remove as que saíram
await ajustarValorNoite(gerente, { reservaId: r.id, data: dia1, valor: 11111, motivo: 'cortesia' });
await alterarDatas(a, { reservaId: r.id, entrada: dia1, saida: dia3 });
const n = await obterNoites(db, r.id);
expect(n.find((x) => x.data === dia1)!.valor).toBe(11111);
expect(n.find((x) => x.data === dia2)!.valor).toBe(categoria.valorBase);
await alterarDatas(a, { reservaId: r.id, entrada: dia2, saida: dia3 });
expect((await obterNoites(db, r.id)).map((x) => x.data)).toEqual([dia2]);
// troca mantém valores e checa capacidade e conflito
await trocarQuarto(a, { reservaId: r.id, quartoId: outro.id });
expect((await obterNoites(db, r.id))[0].valor).toBe(categoria.valorBase);
await expect(trocarQuarto(a, { reservaId: r.id, quartoId: quartoPequeno.id })).rejects.toMatchObject({ codigo: 'CAPACIDADE_EXCEDIDA' });
// ajuste exige permissão e motivo, e é auditado
await expect(ajustarValorNoite(atorCom(), { reservaId: r.id, data: dia2, valor: 1, motivo: 'x' })).rejects.toBeInstanceOf(ErroPermissao);
expect(await ultimaAuditoria()).toMatchObject({ acao: 'reserva.ajuste_valor' });
// cancelar libera o quarto e grava encerrada_em
await cancelarReserva(a, { reservaId: r.id, motivo: 'desistiu' });
await expect(criarReserva(a, /* mesmo quarto e período */)).resolves.toBeDefined();
expect((await obterReserva(a, r.id)).encerradaEm).not.toBeNull();
await expect(cancelarReserva(a, { reservaId: r.id, motivo: 'de novo' })).rejects.toMatchObject({ codigo: 'SITUACAO_INVALIDA' });
// não comparecimento só a partir da data de entrada
await expect(marcarNaoCompareceu(a, reservaFutura.id)).rejects.toMatchObject({ codigo: 'ANTES_DA_ENTRADA' });
// bloqueio em cima de reserva é recusado
await expect(criarBloqueio(g, { quartoId, inicio: dia1, fim: dia2, motivo: 'pintura' })).rejects.toMatchObject({ codigo: 'QUARTO_INDISPONIVEL' });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Reserva `em_hospedagem` só altera a saída, para prorrogar. `alocacoesFuturas` é usada nas ações de desativar quarto ou categoria, em `actions.ts`, porque `quartos` não conhece `reservas`. A ação recusa e lista a reserva encontrada (`QUARTO_COM_RESERVAS`).
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(reservas): adiciona alterações, cancelamento e bloqueios`).

### Tarefa 4: Check-in

**Files:**
- Create: `src/modules/hospedagens/schema.ts`, `src/modules/hospedagens/service.ts`
- Test: `testes/integracao/hospedagens/checkin.test.ts`

**Interfaces:**
- Consumes: `hospedeTemDocumento`, `obterQuarto`, `criarReserva`, `marcarEmHospedagem`.
- Produces:
  - `type Acompanhante = { nome: string; documento?: string; nascimento?: DataISO }`
  - `fazerCheckin(ator, { reservaId, acompanhantes: Acompanhante[] }, tx?): Promise<Hospedagem>`
  - `checkinSemReserva(ator, { titularId, quartoId, saida, numeroHospedes, acompanhantes }): Promise<Hospedagem>`
  - `obterHospedagemDaReserva(tx: Db, reservaId): Promise<Hospedagem | null>`
  - Fábrica `novaHospedagem(campos?)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const h = await fazerCheckin(a, { reservaId: r.id, acompanhantes: [{ nome: 'Ana' }] });
expect((await obterReserva(a, r.id)).situacao).toBe('em_hospedagem');
// documento obrigatório aqui
await expect(fazerCheckin(a, { reservaId: semDocumento.id, acompanhantes: [] })).rejects.toMatchObject({ codigo: 'HOSPEDE_SEM_DOCUMENTO' });
// duas abas
const dupla = await Promise.allSettled([1, 2].map(() => fazerCheckin(a, { reservaId: r2.id, acompanhantes: [] })));
expect(dupla.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
expect(await contarHospedagensDe(r2.id)).toBe(1);
// período: antes da entrada não; chegada atrasada sim
await expect(fazerCheckin(a, { reservaId: futura.id, acompanhantes: [] })).rejects.toMatchObject({ codigo: 'FORA_DO_PERIODO' });
await expect(fazerCheckin(a, { reservaId: entrouOntem.id, acompanhantes: [] })).resolves.toBeDefined();
// quarto em limpeza exige a permissão específica
await marcarEmLimpeza(db, quarto.id);
await expect(fazerCheckin(a, { reservaId: r3.id, acompanhantes: [] })).rejects.toMatchObject({ codigo: 'QUARTO_EM_LIMPEZA' });
await expect(fazerCheckin(atorCom('hospedagens.checkin', 'hospedagens.checkin_quarto_em_limpeza'), { reservaId: r3.id, acompanhantes: [] })).resolves.toBeDefined();
// sem reserva: precisa das duas permissões e cria tudo junto
const w = await checkinSemReserva(atorCom('reservas.criar', 'hospedagens.checkin'), { titularId, quartoId, saida: amanha, numeroHospedes: 1, acompanhantes: [] });
expect((await obterReserva(ator, w.reservaId)).situacao).toBe('em_hospedagem');
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** `fazerCheckin` chama `travarReserva` antes de validar a situação. `hospedagens.reserva_id` é único.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(hospedagens): adiciona check-in`).

### Tarefa 5: Check-out e painel de quartos

**Files:**
- Modify: `src/modules/hospedagens/service.ts`
- Test: `testes/integracao/hospedagens/checkout.test.ts`

**Interfaces:**
- Consumes: `marcarConcluida`, `encurtarEstadia`, `marcarEmLimpeza`, `statusDoQuarto`.
- Produces:
  - `fazerCheckout(ator, { hospedagemId, manterNoitesNaoUsadas?: boolean }, tx?): Promise<void>`
  - `painelQuartos(ator, hoje?: DataISO): Promise<{ quartoId, numero, categoria, status: StatusQuarto, chegadaHoje: boolean, reservaId?, hospedagemId? }[]>`
  - `saidasAtrasadas(ator, hoje?: DataISO)`, `chegadasDe(ator, data)`, `saidasDe(ator, data)`
  - `listarHospedagens(ator, { ativas?, termo?, pagina })`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
await fazerCheckout(a, { hospedagemId: h.id });
expect((await obterReserva(a, r.id)).situacao).toBe('concluida');
expect((await obterQuarto(db, q.id)).situacao).toBe('limpeza');
await expect(fazerCheckout(a, { hospedagemId: h.id })).rejects.toMatchObject({ codigo: 'HOSPEDAGEM_ENCERRADA' });
// saída antecipada remove as noites não usadas
// entrada hoje, saída em 3 dias, checkout amanhã: sobra 1 noite
expect((await obterNoites(db, r2.id)).length).toBe(1);
// manter noites exige reservas.ajustar_valor
await expect(fazerCheckout(a, { hospedagemId: h3.id, manterNoitesNaoUsadas: true })).rejects.toBeInstanceOf(ErroPermissao);
// check-out no mesmo dia do check-in mantém uma noite
expect((await obterNoites(db, r4.id)).length).toBe(1);
// após a antecipação, o quarto fica livre para outro hóspede
await expect(criarReserva(a, /* quarto de r2, de amanhã até a saída original */)).resolves.toBeDefined();
// status
const p = await painelQuartos(a, hoje);
expect(p.find((x) => x.quartoId === qOcupado.id)!.status).toBe('ocupado');
expect(p.find((x) => x.quartoId === qChegada.id)!.status).toBe('reservado');
expect(p.find((x) => x.quartoId === qLimpezaComChegada.id)).toMatchObject({ status: 'limpeza', chegadaHoje: true });
expect(p.find((x) => x.quartoId === qBloqueado.id)!.status).toBe('manutencao');
// passou da data e não saiu: alerta, sem encerrar
expect((await saidasAtrasadas(a, hoje)).map((x) => x.hospedagemId)).toContain(atrasada.id);
expect(p.find((x) => x.quartoId === atrasada.quartoId)!.status).toBe('ocupado');
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Quartos inativos ficam fora do painel. A saída encurtada é `max(hoje, entrada + 1 dia)`.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(hospedagens): adiciona check-out e painel de quartos`).

### Tarefa 6: Telas de operação

**Files:**
- Create: `src/app/(painel)/mapa/*`, `src/app/(painel)/quartos/*`, `src/app/(painel)/reservas/*`, `src/app/(painel)/hospedagens/*`
- Modify: `src/ui/menu.ts`
- Test: `testes/navegador/operacao.spec.ts`

**Interfaces:**
- Consumes: serviços das Tarefas 1 a 5.
- Produces: rotas `/mapa`, `/quartos`, `/reservas`, `/reservas/[id]`, `/hospedagens`. A página `/reservas/[id]` tem uma área para a conta, preenchida na fase 4.

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
test('cria reserva pelo mapa, faz check-in e check-out', async ({ page }) => {
  /* clica célula livre; escolhe hóspede; salva; bloco aparece; abre; check-in; status Ocupado; check-out; status Limpeza */ });
test('conflito mostra a mensagem com quarto, datas e link', async ({ page }) => {});
test('hóspede sem documento: check-in pede o documento', async ({ page }) => {});
test('governança libera quarto em limpeza pelo celular', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); /* botão "Marcar como limpo" visível com ao menos 44 px de altura */ });
test('mapa no celular: rolagem horizontal só na grade', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360); });
test('chegada sem reserva pela tela de quartos', async ({ page }) => {});
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:e2e`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O mapa é uma grade com a coluna de quartos fixa, 14 dias por padrão, com navegação de período. Cada status tem cor e rótulo em texto, para não depender só de cor.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ui): adiciona mapa, reservas e check-in/check-out`).
