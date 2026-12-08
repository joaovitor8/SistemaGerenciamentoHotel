// O que é: testes do check-out com a conta em aberto.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { lancarExtra, resumoDaConta } from "@/modules/cobranca/service";
import { fazerCheckin, fazerCheckout } from "@/modules/hospedagens/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaReserva, novoPagamento } from "@testes/apoio/fabricas";

const rec = atorCom("hospedagens.checkin", "hospedagens.checkout");
const hoje = hojeBrasil();

beforeEach(limparBanco);

async function hospedado() {
  const r = await novaReserva({ entrada: hoje, saida: adicionarDias(hoje, 1) });
  const h = await fazerCheckin(rec, { reservaId: r.id, acompanhantes: [] });
  return { r, h };
}

describe("check-out e saldo", () => {
  it("com saldo pendente, só quem pode encerra, e o valor continua a receber", async () => {
    const { r, h } = await hospedado();
    await expect(fazerCheckout(rec, { hospedagemId: h.id })).rejects.toMatchObject({ codigo: "SALDO_PENDENTE" });
    await fazerCheckout(atorCom("hospedagens.checkout", "hospedagens.checkout_com_saldo"), { hospedagemId: h.id });
    expect(await ultimaAuditoria()).toMatchObject({ acao: "hospedagem.checkout_com_saldo", entidadeId: r.id });
    expect((await resumoDaConta(db, r.id)).saldo).toBeGreaterThan(0);
  });

  it("conta quitada encerra normalmente", async () => {
    const { r, h } = await hospedado();
    const { saldo } = await resumoDaConta(db, r.id);
    await novoPagamento({ reservaId: r.id, valor: saldo });
    await expect(fazerCheckout(rec, { hospedagemId: h.id })).resolves.toBeUndefined();
  });

  it("valor a devolver também impede o check-out, mesmo com a permissão de saldo", async () => {
    const { r, h } = await hospedado();
    await lancarExtra(atorCom("contas.lancar_extra"), { reservaId: r.id, descricao: "x", valor: 5000 });
    const { saldo } = await resumoDaConta(db, r.id);
    await novoPagamento({ reservaId: r.id, valor: saldo });
    // Remove o extra para a conta ficar com crédito do hóspede.
    const { contaLancamentos } = await import("@/modules/cobranca/schema");
    await db.colecao(contaLancamentos).remover(() => true);
    await expect(
      fazerCheckout(atorCom("hospedagens.checkout", "hospedagens.checkout_com_saldo"), { hospedagemId: h.id }),
    ).rejects.toMatchObject({ codigo: "SALDO_A_DEVOLVER" });
  });
});
