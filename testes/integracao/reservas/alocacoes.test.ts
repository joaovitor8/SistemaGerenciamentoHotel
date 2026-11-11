// O que é: testes das alocações, que impedem vender o mesmo quarto duas vezes.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { alocar, desativarAlocacao, moverAlocacao } from "@/modules/reservas/alocacoes";
import { limparBanco } from "@testes/apoio/db";
import { novoQuarto } from "@testes/apoio/fabricas";

beforeEach(limparBanco);

describe("alocar", () => {
  it("aceita saída e entrada no mesmo dia e recusa sobreposição", async () => {
    const q = await novoQuarto({ numero: "12" });
    await alocar(db, { quartoId: q.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" });
    await expect(
      alocar(db, { quartoId: q.id, entrada: "2026-11-12", saida: "2026-11-13", tipo: "reserva" }),
    ).resolves.toBeDefined();
    await expect(
      alocar(db, { quartoId: q.id, entrada: "2026-11-08", saida: "2026-11-10", tipo: "reserva" }),
    ).resolves.toBeDefined();
    await expect(
      alocar(db, { quartoId: q.id, entrada: "2026-11-11", saida: "2026-11-12", tipo: "reserva" }),
    ).rejects.toMatchObject({
      codigo: "QUARTO_INDISPONIVEL",
      message: expect.stringContaining("Quarto 12"),
    });
  });

  it("bloqueio conflita com reserva e cita a manutenção", async () => {
    const q = await novoQuarto();
    await alocar(db, { quartoId: q.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "bloqueio", motivo: "Pintura" });
    await expect(
      alocar(db, { quartoId: q.id, entrada: "2026-11-11", saida: "2026-11-12", tipo: "reserva" }),
    ).rejects.toMatchObject({ codigo: "QUARTO_INDISPONIVEL", message: expect.stringContaining("Pintura") });
  });

  it("quartos diferentes não conflitam", async () => {
    const a = await novoQuarto();
    const b = await novoQuarto();
    await alocar(db, { quartoId: a.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" });
    await expect(
      alocar(db, { quartoId: b.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" }),
    ).resolves.toBeDefined();
  });

  it("dez gravações simultâneas no mesmo período: só uma passa", async () => {
    const q = await novoQuarto();
    const r = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        db.transaction((tx) =>
          alocar(tx, { quartoId: q.id, entrada: "2026-12-01", saida: "2026-12-03", tipo: "reserva" }),
        ),
      ),
    );
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const recusas = r.filter((x) => x.status === "rejected") as PromiseRejectedResult[];
    expect(recusas.every((x) => x.reason.codigo === "QUARTO_INDISPONIVEL")).toBe(true);
  });

  it("gravação ainda não confirmada também impede a segunda", async () => {
    const q = await novoQuarto();
    const periodo = { quartoId: q.id, entrada: "2026-12-10", saida: "2026-12-12", tipo: "reserva" as const };
    let liberar!: () => void;
    const segurar = new Promise<void>((r) => (liberar = r));
    let alocou!: () => void;
    const alocada = new Promise<void>((r) => (alocou = r));
    // A primeira transação aloca e fica aberta até a segunda tentar.
    const primeira = db.transaction(async (tx) => {
      await alocar(tx, periodo);
      alocou();
      await segurar;
    });
    await alocada;
    const segunda = db.transaction((tx) => alocar(tx, periodo));
    await new Promise((r) => setTimeout(r, 300));
    liberar();
    await primeira;
    await expect(segunda).rejects.toMatchObject({ codigo: "QUARTO_INDISPONIVEL" });
  });

  it("desativar libera o período", async () => {
    const q = await novoQuarto();
    const { id } = await alocar(db, { quartoId: q.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" });
    await desativarAlocacao(db, id);
    await expect(
      alocar(db, { quartoId: q.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" }),
    ).resolves.toBeDefined();
  });
});

describe("moverAlocacao", () => {
  it("move sem conflitar consigo mesma e recusa período ocupado", async () => {
    const q = await novoQuarto();
    const outro = await novoQuarto();
    const { id } = await alocar(db, { quartoId: q.id, entrada: "2026-11-10", saida: "2026-11-12", tipo: "reserva" });
    await moverAlocacao(db, id, { quartoId: q.id, entrada: "2026-11-11", saida: "2026-11-14" });
    await alocar(db, { quartoId: outro.id, entrada: "2026-11-10", saida: "2026-11-20", tipo: "reserva" });
    await expect(
      moverAlocacao(db, id, { quartoId: outro.id, entrada: "2026-11-11", saida: "2026-11-14" }),
    ).rejects.toMatchObject({ codigo: "QUARTO_INDISPONIVEL" });
  });
});
