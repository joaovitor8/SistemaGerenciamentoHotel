// O que é: testes dos turnos de caixa: abertura, movimentos e fechamento.
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { caixaTurnos } from "@/modules/caixa/schema";
import {
  abrirTurno,
  fecharTurno,
  listarTurnos,
  obterTurno,
  registrarMovimento,
  registrarReforco,
  registrarSangria,
  turnoAberto,
} from "@/modules/caixa/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom } from "@testes/apoio/fabricas";

const rec = atorCom("caixa.ver", "caixa.operar");
const outro = atorCom("caixa.ver", "caixa.operar");
const gerente = atorCom("caixa.ver", "caixa.operar", "caixa.fechar_qualquer");

beforeEach(limparBanco);

describe("turnos", () => {
  it("abre um turno por vez, inclusive com aberturas simultâneas", async () => {
    await abrirTurno(rec, { valorInicial: 10000 });
    await expect(abrirTurno(rec, { valorInicial: 0 })).rejects.toMatchObject({ codigo: "TURNO_JA_ABERTO" });
    await limparBanco();
    const r = await Promise.allSettled([abrirTurno(rec, { valorInicial: 1 }), abrirTurno(outro, { valorInicial: 2 })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("fecha com esperado, contado e diferença, e registra na auditoria", async () => {
    const t = await abrirTurno(rec, { valorInicial: 10000 });
    await registrarSangria(rec, { valor: 2000, motivo: "cofre" });
    await registrarReforco(rec, { valor: 500, motivo: "troco" });
    await registrarMovimento(db, { tipo: "pagamento", valor: 3000, autorId: rec.usuarioId });
    expect((await obterTurno(rec, t.id)).esperado).toBe(11500);
    expect(await fecharTurno(rec, { turnoId: t.id, valorContado: 11000 })).toEqual({
      esperado: 11500,
      contado: 11000,
      diferenca: -500,
    });
    expect(await ultimaAuditoria()).toMatchObject({ acao: "caixa.fechamento", entidadeId: t.id });
    expect(await turnoAberto(db)).toBeNull();
  });

  it("turno fechado não muda e não recebe movimentos", async () => {
    const t = await abrirTurno(rec, { valorInicial: 0 });
    await fecharTurno(rec, { turnoId: t.id, valorContado: 0 });
    await expect(fecharTurno(gerente, { turnoId: t.id, valorContado: 0 })).rejects.toMatchObject({
      codigo: "TURNO_FECHADO",
    });
    await expect(
      registrarMovimento(db, { tipo: "pagamento", valor: 1, autorId: rec.usuarioId }),
    ).rejects.toMatchObject({ codigo: "CAIXA_FECHADO" });
  });

  it("só quem abriu fecha, ou quem pode fechar qualquer caixa", async () => {
    const t = await abrirTurno(rec, { valorInicial: 0 });
    await expect(fecharTurno(outro, { turnoId: t.id, valorContado: 0 })).rejects.toBeInstanceOf(ErroPermissao);
    await expect(fecharTurno(gerente, { turnoId: t.id, valorContado: 0 })).resolves.toBeDefined();
  });

  it("turno aberto ontem continua recebendo movimentos", async () => {
    const t = await abrirTurno(rec, { valorInicial: 0 });
    await db
      .update(caixaTurnos)
      .set({ abertoEm: new Date(Date.now() - 26 * 3600_000) })
      .where(eq(caixaTurnos.id, t.id));
    await expect(
      registrarMovimento(db, { tipo: "pagamento", valor: 1, autorId: rec.usuarioId }),
    ).resolves.toMatchObject({ turnoId: t.id });
  });

  it("recusa valores e motivos inválidos e sangria maior que o saldo", async () => {
    await expect(abrirTurno(rec, { valorInicial: -1 })).rejects.toBeInstanceOf(ErroValidacao);
    await abrirTurno(rec, { valorInicial: 1000 });
    await expect(registrarSangria(rec, { valor: 100, motivo: "" })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(registrarReforco(rec, { valor: 0, motivo: "x" })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(registrarSangria(rec, { valor: 1001, motivo: "x" })).rejects.toMatchObject({
      codigo: "SALDO_INSUFICIENTE",
    });
    await expect(registrarSangria(rec, { valor: 100, motivo: "x" })).resolves.toBeUndefined();
  });

  it("lista os turnos e exige permissão", async () => {
    const t = await abrirTurno(rec, { valorInicial: 0 });
    expect((await listarTurnos(rec, { pagina: 1 })).itens.map((i) => i.id)).toEqual([t.id]);
    const sem = atorCom();
    for (const chamada of [
      () => abrirTurno(sem, { valorInicial: 0 }),
      () => registrarSangria(sem, { valor: 1, motivo: "x" }),
      () => registrarReforco(sem, { valor: 1, motivo: "x" }),
      () => fecharTurno(sem, { turnoId: t.id, valorContado: 0 }),
      () => obterTurno(sem, t.id),
      () => listarTurnos(sem, { pagina: 1 }),
    ])
      await expect(chamada()).rejects.toBeInstanceOf(ErroPermissao);
  });
});
