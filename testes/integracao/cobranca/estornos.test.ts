// O que é: testes de estornos de pagamento.
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { abrirTurno, fecharTurno } from "@/modules/caixa/service";
import { baixarParcelas, estornarPagamento } from "@/modules/cobranca/pagamentos";
import { pagamentos, parcelas } from "@/modules/cobranca/schema";
import { resumoDaConta } from "@/modules/cobranca/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "@testes/apoio/fabricas";

const ger = atorCom("pagamentos.estornar", "pagamentos.registrar", "caixa.operar", "parcelas.baixar");

beforeEach(limparBanco);

async function reservaDe(valorBase: number) {
  const categoria = await novaCategoria({ valorBase });
  return novaReserva({ quartoId: (await novoQuarto({ categoriaId: categoria.id })).id });
}

describe("estornarPagamento", () => {
  it("estorno parcial, repetível até o valor pago, sem mexer no original", async () => {
    const r = await reservaDe(10000);
    const p = await novoPagamento({ reservaId: r.id, valor: 10000 });
    await estornarPagamento(ger, { pagamentoId: p.id, valor: 3000, motivo: "erro", chaveIdempotencia: "estorno-1" });
    await estornarPagamento(ger, { pagamentoId: p.id, valor: 3000, motivo: "erro", chaveIdempotencia: "estorno-2" });
    await expect(
      estornarPagamento(ger, { pagamentoId: p.id, valor: 4001, motivo: "x", chaveIdempotencia: "estorno-3" }),
    ).rejects.toMatchObject({ codigo: "ESTORNO_MAIOR_QUE_PAGO" });
    await expect(
      estornarPagamento(ger, { pagamentoId: p.id, motivo: "", chaveIdempotencia: "estorno-4" }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    expect((await resumoDaConta(db, r.id)).pago).toBe(4000);
    expect(await ultimaAuditoria()).toMatchObject({ acao: "pagamento.estorno" });
    const [original] = await db.select().from(pagamentos).where(eq(pagamentos.id, p.id));
    expect(original.valor).toBe(10000);
  });

  it("a mesma chave não estorna duas vezes, e estorno não é estornado", async () => {
    const p = await novoPagamento({ valor: 5000 });
    const e1 = await estornarPagamento(ger, { pagamentoId: p.id, valor: 1000, motivo: "x", chaveIdempotencia: "estorno-5" });
    const e2 = await estornarPagamento(ger, { pagamentoId: p.id, valor: 1000, motivo: "x", chaveIdempotencia: "estorno-5" });
    expect(e2.id).toBe(e1.id);
    await expect(
      estornarPagamento(ger, { pagamentoId: e1.id, motivo: "x", chaveIdempotencia: "estorno-6" }),
    ).rejects.toMatchObject({ codigo: "ESTORNO_DE_ESTORNO" });
  });

  it("estorno em dinheiro sai do caixa e exige caixa aberto", async () => {
    const t = await abrirTurno(ger, { valorInicial: 0 });
    const din = await novoPagamento({ forma: "dinheiro", valor: 5000 });
    await estornarPagamento(ger, { pagamentoId: din.id, motivo: "x", chaveIdempotencia: "estorno-7" });
    expect((await fecharTurno(ger, { turnoId: t.id, valorContado: 0 })).esperado).toBe(0);
    const t2 = await abrirTurno(ger, { valorInicial: 5000 });
    const din2 = await novoPagamento({ forma: "dinheiro", valor: 100 });
    await fecharTurno(ger, { turnoId: t2.id, valorContado: 5100 });
    await expect(
      estornarPagamento(ger, { pagamentoId: din2.id, motivo: "x", chaveIdempotencia: "estorno-8" }),
    ).rejects.toMatchObject({ codigo: "CAIXA_FECHADO" });
  });

  it("crédito: só total, cancela as pendentes e mantém as recebidas", async () => {
    const cred = await novoPagamento({ forma: "cartao_credito", valor: 10000, parcelas: 2 });
    const doCredito = await db.select().from(parcelas).where(eq(parcelas.pagamentoId, cred.id));
    await baixarParcelas(ger, { ids: [doCredito[0].id], recebidaEm: hojeBrasil() });
    await expect(
      estornarPagamento(ger, { pagamentoId: cred.id, valor: 100, motivo: "x", chaveIdempotencia: "estorno-9" }),
    ).rejects.toMatchObject({ codigo: "ESTORNO_PARCIAL_CREDITO" });
    await estornarPagamento(ger, { pagamentoId: cred.id, motivo: "x", chaveIdempotencia: "estorno-10" });
    const depois = await db.select().from(parcelas).where(eq(parcelas.pagamentoId, cred.id));
    expect(depois.find((p) => p.id === doCredito[0].id)!.situacao).toBe("recebida");
    expect(depois.find((p) => p.id === doCredito[1].id)!.situacao).toBe("cancelada");
  });

  it("exige permissão", async () => {
    const p = await novoPagamento();
    await expect(
      estornarPagamento(atorCom(), { pagamentoId: p.id, motivo: "x", chaveIdempotencia: "estorno-11" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });

  it("crédito à vista aceita estorno parcial", async () => {
    const cred = await novoPagamento({ forma: "cartao_credito", valor: 10000, parcelas: 1 });
    const estorno = await estornarPagamento(ger, { pagamentoId: cred.id, valor: 2500, motivo: "x", chaveIdempotencia: "estorno-avista" });
    expect(estorno.valor).toBe(-2500);
    const [parcela] = await db.select().from(parcelas).where(eq(parcelas.pagamentoId, cred.id));
    expect(parcela).toMatchObject({ situacao: "pendente", bruto: 7500 });
    await estornarPagamento(ger, { pagamentoId: cred.id, motivo: "x", chaveIdempotencia: "estorno-avista-2" });
    expect((await db.select().from(parcelas).where(eq(parcelas.pagamentoId, cred.id)))[0].situacao).toBe("cancelada");
  });
});
