// O que é: testes da conta da reserva: extras e descontos.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { concederDesconto, lancarExtra, obterConta, resumoDaConta } from "@/modules/cobranca/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { cancelarReserva } from "@/modules/reservas/service";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "@testes/apoio/fabricas";

const rec = atorCom("contas.ver", "contas.lancar_extra");
const ger = atorCom("contas.ver", "contas.conceder_desconto");

beforeEach(limparBanco);

async function reservaDe30000() {
  const categoria = await novaCategoria({ valorBase: 30000 });
  const quarto = await novoQuarto({ categoriaId: categoria.id });
  return novaReserva({ quartoId: quarto.id });
}

describe("conta", () => {
  it("começa com o valor das noites e soma extras", async () => {
    const r = await reservaDe30000();
    expect(await resumoDaConta(db, r.id)).toEqual({
      noites: 30000,
      extras: 0,
      descontos: 0,
      total: 30000,
      pago: 0,
      saldo: 30000,
    });
    await lancarExtra(rec, { reservaId: r.id, descricao: "Frigobar", valor: 1500 });
    expect((await resumoDaConta(db, r.id)).total).toBe(31500);
    const conta = await obterConta(rec, r.id);
    expect(conta.lancamentos).toEqual([expect.objectContaining({ tipo: "extra", descricao: "Frigobar", valor: 1500 })]);
  });

  it("desconto exige permissão, não passa do total e fica na auditoria", async () => {
    const r = await reservaDe30000();
    await expect(concederDesconto(rec, { reservaId: r.id, descricao: "x", valor: 1 })).rejects.toBeInstanceOf(
      ErroPermissao,
    );
    await concederDesconto(ger, { reservaId: r.id, descricao: "fidelidade", valor: 1000 });
    expect(await ultimaAuditoria()).toMatchObject({ acao: "conta.desconto", entidadeId: r.id });
    await expect(concederDesconto(ger, { reservaId: r.id, descricao: "x", valor: 29001 })).rejects.toMatchObject({
      codigo: "DESCONTO_MAIOR_QUE_TOTAL",
    });
    expect((await resumoDaConta(db, r.id)).total).toBe(29000);
  });

  it("recusa valor zero, descrição vazia e falta de permissão", async () => {
    const r = await reservaDe30000();
    await expect(lancarExtra(rec, { reservaId: r.id, descricao: "x", valor: 0 })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(lancarExtra(rec, { reservaId: r.id, descricao: " ", valor: 10 })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(lancarExtra(atorCom(), { reservaId: r.id, descricao: "x", valor: 10 })).rejects.toBeInstanceOf(
      ErroPermissao,
    );
    await expect(obterConta(atorCom(), r.id)).rejects.toBeInstanceOf(ErroPermissao);
  });

  it("reserva cancelada não cobra diárias: fica a multa menos o que foi pago", async () => {
    const r = await reservaDe30000();
    await novoPagamento({ reservaId: r.id, valor: 10000 });
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: r.id, motivo: "Desistiu" });
    await lancarExtra(rec, { reservaId: r.id, descricao: "Multa de cancelamento", valor: 5000 });
    expect(await resumoDaConta(db, r.id)).toMatchObject({ noites: 0, total: 5000, pago: 10000, saldo: -5000 });
  });
});
