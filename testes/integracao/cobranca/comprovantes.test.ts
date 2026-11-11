// O que é: testes da emissão e da segunda via dos comprovantes.
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroNaoEncontrado, ErroPermissao } from "@/lib/erros";
import { baixarComprovante, emitirComprovante } from "@/modules/cobranca/comprovantes";
import { comprovantes } from "@/modules/cobranca/schema";
import { atualizarHospede } from "@/modules/hospedes/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, cpfValido, novaReserva, novoHospede, novoPagamento } from "@testes/apoio/fabricas";

const rec = atorCom("comprovantes.emitir");

beforeEach(limparBanco);

async function obterComprovante(id: string) {
  const [c] = await db.select().from(comprovantes).where(eq(comprovantes.id, id));
  return c;
}

describe("comprovantes", () => {
  it("numeração em sequência, sem pular depois de uma falha", async () => {
    const r = await novaReserva();
    const p = await novoPagamento({ reservaId: r.id, valor: 1000 });
    const a = await emitirComprovante(rec, { tipo: "pagamento", reservaId: r.id, pagamentoId: p.id });
    const b = await emitirComprovante(rec, { tipo: "extrato_fechamento", reservaId: r.id });
    expect(b.numero).toBe(a.numero + 1);
    await expect(
      emitirComprovante(rec, { tipo: "pagamento", reservaId: r.id, pagamentoId: "00000000-0000-0000-0000-000000000000" }),
    ).rejects.toBeInstanceOf(ErroNaoEncontrado);
    expect((await emitirComprovante(rec, { tipo: "extrato_fechamento", reservaId: r.id })).numero).toBe(b.numero + 1);
  });

  it("a segunda via usa os dados gravados e vem marcada", async () => {
    const titular = await novoHospede({ nome: "Nome Antigo", cpf: cpfValido() });
    const r = await novaReserva({ titularId: titular.id });
    const p = await novoPagamento({ reservaId: r.id, valor: 1000 });
    const a = await emitirComprovante(rec, { tipo: "pagamento", reservaId: r.id, pagamentoId: p.id });
    expect((a.dados as { hospede: { documento: string } }).hospede.documento).toMatch(/^\*\*\*\./);
    await atualizarHospede(atorCom("hospedes.editar"), titular.id, { nome: "Nome Novo", nacionalidade: "BR" });
    const primeira = await baixarComprovante(rec, a.id);
    expect(primeira.pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(primeira.nomeArquivo).toBe(`comprovante-${a.numero}.pdf`);
    expect((await obterComprovante(a.id)).dados).toMatchObject({ hospede: { nome: "Nome Antigo" } });
    expect((await obterComprovante(a.id)).impressoes).toBe(1);
    expect(primeira.segundaVia).toBe(false);
    expect((await baixarComprovante(rec, a.id)).segundaVia).toBe(true);
  });

  it("recusa pagamento de outra reserva e falta de permissão", async () => {
    const r = await novaReserva();
    const outro = await novoPagamento({ valor: 1000 });
    await expect(
      emitirComprovante(rec, { tipo: "pagamento", reservaId: r.id, pagamentoId: outro.id }),
    ).rejects.toBeInstanceOf(ErroNaoEncontrado);
    await expect(emitirComprovante(atorCom(), { tipo: "extrato_fechamento", reservaId: r.id })).rejects.toBeInstanceOf(
      ErroPermissao,
    );
    const c = await emitirComprovante(rec, { tipo: "extrato_fechamento", reservaId: r.id });
    await expect(baixarComprovante(atorCom(), c.id)).rejects.toBeInstanceOf(ErroPermissao);
  });
});
