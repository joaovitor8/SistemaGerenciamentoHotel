// O que é: testes de pagamentos, duplo clique, caixa e parcelas do cartão.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { abrirTurno, fecharTurno } from "@/modules/caixa/service";
import { baixarParcelas, listarParcelas, registrarPagamento } from "@/modules/cobranca/pagamentos";
import { resumoDaConta } from "@/modules/cobranca/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoQuarto } from "@testes/apoio/fabricas";

const rec = atorCom("pagamentos.registrar", "caixa.operar", "caixa.ver");
const fin = atorCom("parcelas.baixar", "contas.ver");

beforeEach(limparBanco);

async function reservaDe(valorBase: number) {
  const categoria = await novaCategoria({ valorBase });
  return novaReserva({ quartoId: (await novoQuarto({ categoriaId: categoria.id })).id });
}

describe("registrarPagamento", () => {
  it("a mesma chave devolve o pagamento original, sem lançar de novo", async () => {
    const r = await reservaDe(30000);
    const p = await registrarPagamento(rec, { reservaId: r.id, forma: "pix", valor: 1000, chaveIdempotencia: "chave-001" });
    const repetido = await registrarPagamento(rec, { reservaId: r.id, forma: "pix", valor: 1000, chaveIdempotencia: "chave-001" });
    expect(repetido.id).toBe(p.id);
    expect((await resumoDaConta(db, r.id)).pago).toBe(1000);
  });

  it("recusa zero, negativo, mais que o saldo e parcelas demais", async () => {
    const r = await reservaDe(30000);
    const base = { reservaId: r.id, forma: "pix" as const, chaveIdempotencia: "chave-002" };
    await expect(registrarPagamento(rec, { ...base, valor: 0 })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(registrarPagamento(rec, { ...base, valor: -1 })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(registrarPagamento(rec, { ...base, valor: 30001 })).rejects.toMatchObject({
      codigo: "VALOR_MAIOR_QUE_SALDO",
    });
    await expect(
      registrarPagamento(rec, { ...base, forma: "cartao_credito", valor: 100, parcelas: 13 }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      registrarPagamento(rec, { ...base, forma: "cartao_credito", valor: 2, parcelas: 3 }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    // Valor estranho vindo do formulário é recusado, não trocado por um padrão.
    await expect(registrarPagamento(rec, { ...base, valor: 1000, forma: "boleto" as "pix" })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      registrarPagamento(rec, { ...base, valor: 1000, forma: "cartao_credito", parcelas: Number.NaN }),
    ).rejects.toBeInstanceOf(ErroValidacao);
  });

  it("dois atendentes ao mesmo tempo não passam do saldo", async () => {
    const r = await reservaDe(10000);
    const tentativas = await Promise.allSettled(
      ["chave-a-000", "chave-b-000"].map((chave) =>
        registrarPagamento(rec, { reservaId: r.id, forma: "pix", valor: 10000, chaveIdempotencia: chave }),
      ),
    );
    expect(tentativas.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await resumoDaConta(db, r.id)).saldo).toBe(0);
  });

  it("dinheiro exige caixa aberto e entra no turno; PIX só se vincula", async () => {
    const r = await reservaDe(30000);
    const base = { reservaId: r.id, valor: 100 };
    await expect(
      registrarPagamento(rec, { ...base, forma: "dinheiro", chaveIdempotencia: "chave-003" }),
    ).rejects.toMatchObject({ codigo: "CAIXA_FECHADO" });
    const t = await abrirTurno(rec, { valorInicial: 0 });
    expect((await registrarPagamento(rec, { ...base, forma: "dinheiro", chaveIdempotencia: "chave-004" })).turnoId).toBe(t.id);
    expect((await registrarPagamento(rec, { ...base, forma: "pix", chaveIdempotencia: "chave-005" })).turnoId).toBe(t.id);
    expect((await fecharTurno(rec, { turnoId: t.id, valorContado: 100 })).esperado).toBe(100);
  });

  it("crédito gera parcelas e o financeiro dá baixa em lote", async () => {
    const r = await reservaDe(10000);
    await registrarPagamento(rec, {
      reservaId: r.id,
      forma: "cartao_credito",
      valor: 10000,
      parcelas: 2,
      taxaBp: 299,
      chaveIdempotencia: "chave-006",
    });
    expect((await resumoDaConta(db, r.id)).saldo).toBe(0);
    const { itens } = await listarParcelas(fin, { situacao: "pendente", pagina: 1 });
    expect(itens.map((i) => i.bruto)).toEqual([5000, 5000]);
    await baixarParcelas(fin, { ids: itens.map((i) => i.id), recebidaEm: hojeBrasil() });
    expect((await listarParcelas(fin, { situacao: "pendente", pagina: 1 })).itens).toHaveLength(0);
  });

  it("exige permissão", async () => {
    const r = await reservaDe(10000);
    await expect(
      registrarPagamento(atorCom(), { reservaId: r.id, forma: "pix", valor: 1, chaveIdempotencia: "chave-007" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
    await expect(listarParcelas(atorCom(), { pagina: 1 })).rejects.toBeInstanceOf(ErroPermissao);
    await expect(baixarParcelas(atorCom(), { ids: [], recebidaEm: hojeBrasil() })).rejects.toBeInstanceOf(ErroPermissao);
  });
});
