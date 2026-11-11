// O que é: testes das consultas de relatório contra o banco real.
// Onde é usado: "npm run test:int".

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { criarDespesa, salvarCategoriaDespesa } from "@/modules/caixa/despesas";
import { abrirTurno, fecharTurno } from "@/modules/caixa/service";
import { estornarPagamento } from "@/modules/cobranca/pagamentos";
import { pagamentos } from "@/modules/cobranca/schema";
import {
  relatorioMovimentacoes,
  relatorioOcupacao,
  relatorioParcelas,
  relatorioReservas,
  relatorioTurnos,
} from "@/modules/relatorios/service";
import { cancelarReserva } from "@/modules/reservas/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "@testes/apoio/fabricas";

const g = atorCom("relatorios.operacionais", "relatorios.financeiros");
const hoje = hojeBrasil();
const d1 = adicionarDias(hoje, 10);
const d2 = adicionarDias(hoje, 11);

beforeEach(limparBanco);

// Muda a data de criação de um pagamento, para testar o fuso.
async function forcarCriadoEm(id: string, quando: string) {
  await db.update(pagamentos).set({ criadoEm: new Date(quando) }).where(eq(pagamentos.id, id));
}

describe("relatorioOcupacao", () => {
  it("conta só as noites do período e deixa as canceladas de fora", async () => {
    const categoria = await novaCategoria({ valorBase: 30000 });
    const q1 = await novoQuarto({ categoriaId: categoria.id });
    await novoQuarto({ categoriaId: categoria.id });
    await novaReserva({ quartoId: q1.id, entrada: d1, saida: adicionarDias(d1, 2) });
    expect(await relatorioOcupacao(g, { de: d1, ate: d2 })).toMatchObject({
      quartos: 2,
      dias: 2,
      noitesVendidas: 2,
      taxa: 0.5,
      diariaMedia: 30000,
    });
    expect((await relatorioOcupacao(g, { de: d2, ate: d2 })).noitesVendidas).toBe(1);

    const d3 = adicionarDias(hoje, 20);
    const cancelada = await novaReserva({ quartoId: q1.id, entrada: d3, saida: adicionarDias(d3, 1) });
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: cancelada.id, motivo: "Desistiu" });
    expect((await relatorioOcupacao(g, { de: d3, ate: d3 })).noitesVendidas).toBe(0);
  });

  it("período sem dados e hotel sem quartos dão zero, nunca NaN", async () => {
    expect(await relatorioOcupacao(g, { de: "2030-01-01", ate: "2030-01-02" })).toMatchObject({
      noitesVendidas: 0,
      taxa: 0,
      diariaMedia: 0,
    });
  });

  it("exige relatórios operacionais", async () => {
    await expect(relatorioOcupacao(atorCom("relatorios.financeiros"), { de: d1, ate: d2 })).rejects.toBeInstanceOf(
      ErroPermissao,
    );
  });
});

describe("relatorioReservas", () => {
  it("lista as reservas que tocam o período, com hóspede, quarto e total", async () => {
    const categoria = await novaCategoria({ valorBase: 20000 });
    const q = await novoQuarto({ categoriaId: categoria.id });
    await novaReserva({ quartoId: q.id, entrada: d1, saida: adicionarDias(d1, 2), titular: { nome: "Ana Lima" } });
    await novaReserva({ quartoId: q.id, entrada: adicionarDias(hoje, 40), saida: adicionarDias(hoje, 41) });
    const linhas = await relatorioReservas(g, { de: d1, ate: d2 });
    expect(linhas).toEqual([
      expect.objectContaining({ hospede: "Ana Lima", quarto: q.numero, entrada: d1, situacao: "pendente", total: 40000 }),
    ]);
    expect(await relatorioReservas(g, { de: d1, ate: d2, situacao: "cancelada" })).toEqual([]);
  });

  it("reserva cancelada aparece com diárias zeradas, como na conta", async () => {
    const r = await novaReserva({ entrada: d1, saida: adicionarDias(d1, 2) });
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: r.id, motivo: "Desistiu" });
    expect(await relatorioReservas(g, { de: d1, ate: d2 })).toEqual([
      expect.objectContaining({ id: r.id, situacao: "cancelada", total: 0 }),
    ]);
  });
});

describe("relatorioMovimentacoes", () => {
  it("usa o dia de Brasília: 02:30 UTC de 05/11 conta em 04/11", async () => {
    const p = await novoPagamento({ valor: 7000 });
    await forcarCriadoEm(p.id, "2026-11-05T02:30:00Z");
    expect((await relatorioMovimentacoes(g, { de: "2026-11-04", ate: "2026-11-04" })).entradas.pix).toBe(7000);
    expect((await relatorioMovimentacoes(g, { de: "2026-11-05", ate: "2026-11-05" })).entradas.pix).toBe(0);
  });

  it("estornos abatem, despesas pagas saem e as a pagar não", async () => {
    const p = await novoPagamento({ valor: 10000 });
    await novoPagamento({ forma: "cartao_debito", valor: 5000 });
    await estornarPagamento(atorCom("pagamentos.estornar"), {
      pagamentoId: p.id,
      valor: 2000,
      motivo: "Ajuste",
      chaveIdempotencia: randomUUID(),
    });
    const fin = atorCom("despesas.gerenciar");
    const cat = await salvarCategoriaDespesa(fin, { nome: "Lavanderia" });
    await criarDespesa(fin, { categoriaId: cat.id, descricao: "Lençóis", valor: 3000, data: hoje, situacao: "paga", forma: "pix" });
    await criarDespesa(fin, { categoriaId: cat.id, descricao: "Conta futura", valor: 9999, data: hoje, situacao: "a_pagar" });
    const m = await relatorioMovimentacoes(g, { de: adicionarDias(hoje, -1), ate: adicionarDias(hoje, 1) });
    expect(m.entradas).toMatchObject({ pix: 8000, cartao_debito: 5000, dinheiro: 0, cartao_credito: 0 });
    expect(m.saidas).toEqual([{ categoria: "Lavanderia", valor: 3000 }]);
    expect(m).toMatchObject({ totalEntradas: 13000, totalSaidas: 3000, saldo: 10000 });
  });

  it("período sem dados dá zero", async () => {
    expect(await relatorioMovimentacoes(g, { de: "2030-01-01", ate: "2030-01-31" })).toMatchObject({
      totalEntradas: 0,
      totalSaidas: 0,
      saldo: 0,
      saidas: [],
    });
  });

  it("exige relatórios financeiros", async () => {
    await expect(relatorioMovimentacoes(atorCom("relatorios.operacionais"), { de: hoje, ate: hoje })).rejects.toBeInstanceOf(
      ErroPermissao,
    );
  });
});

describe("relatorioParcelas e relatorioTurnos", () => {
  it("parcelas previstas no período, com o hóspede", async () => {
    await novoPagamento({ forma: "cartao_credito", valor: 9000, parcelas: 3 });
    const linhas = await relatorioParcelas(g, { de: hoje, ate: adicionarDias(hoje, 65) });
    expect(linhas.map((l) => [l.numero, l.quantidade, l.bruto])).toEqual([
      [1, 3, 3000],
      [2, 3, 3000],
    ]);
    expect((await relatorioParcelas(g, { de: hoje, ate: adicionarDias(hoje, 100), situacao: "recebida" })).length).toBe(0);
  });

  it("o turno traz o que foi registrado no fechamento", async () => {
    const caixa = atorCom("caixa.operar");
    const turno = await abrirTurno(caixa, { valorInicial: 5000 });
    await novoPagamento({ forma: "dinheiro", valor: 2000 });
    await fecharTurno(caixa, { turnoId: turno.id, valorContado: 6900 });
    const [t] = await relatorioTurnos(g, { de: hoje, ate: hoje });
    expect(t).toMatchObject({ valorInicial: 5000, esperado: 7000, contado: 6900, diferenca: -100 });
  });
});
