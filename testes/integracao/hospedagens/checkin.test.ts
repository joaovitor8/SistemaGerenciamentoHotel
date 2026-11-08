// O que é: testes do check-in, com e sem reserva.
// Onde é usado: "npm run test:int".

import { count, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { hospedagens } from "@/modules/hospedagens/schema";
import { checkinSemReserva, fazerCheckin, obterHospedagemDaReserva } from "@/modules/hospedagens/service";
import { marcarEmLimpeza } from "@/modules/quartos/service";
import { obterReserva } from "@/modules/reservas/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, cpfValido, novaCategoria, novaReserva, novoHospede, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom("hospedagens.checkin", "reservas.ver");
const hoje = hojeBrasil();
const amanha = adicionarDias(hoje, 1);

beforeEach(limparBanco);

async function contarHospedagensDe(reservaId: string) {
  const [r] = await db.select({ n: count() }).from(hospedagens).where(eq(hospedagens.reservaId, reservaId));
  return r.n;
}

describe("fazerCheckin", () => {
  it("passa a reserva para em hospedagem e grava os acompanhantes", async () => {
    const categoria = await novaCategoria({ capacidade: 2 });
    const quarto = await novoQuarto({ categoriaId: categoria.id });
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha, numeroHospedes: 1 });
    const h = await fazerCheckin(a, { reservaId: r.id, acompanhantes: [{ nome: "Ana" }] });
    expect((await obterReserva(a, r.id)).situacao).toBe("em_hospedagem");
    expect(await obterHospedagemDaReserva(db, r.id)).toMatchObject({ id: h.id, checkoutEm: null });
    expect(h.acompanhantes).toEqual([expect.objectContaining({ nome: "Ana" })]);
    expect((await obterReserva(a, r.id)).numeroHospedes).toBe(2);
  });

  it("exige documento do titular, com link para completar o cadastro", async () => {
    const semDoc = await novoHospede({ nome: "Sem documento" });
    const r = await novaReserva({ titularId: semDoc.id, entrada: hoje, saida: amanha });
    await expect(fazerCheckin(a, { reservaId: r.id, acompanhantes: [] })).rejects.toMatchObject({
      codigo: "HOSPEDE_SEM_DOCUMENTO",
      link: `/hospedes/${semDoc.id}`,
    });
  });

  it("duas abas ao mesmo tempo criam uma só hospedagem", async () => {
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    const dupla = await Promise.allSettled([1, 2].map(() => fazerCheckin(a, { reservaId: r.id, acompanhantes: [] })));
    expect(dupla.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((dupla.find((x) => x.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({
      codigo: "SITUACAO_INVALIDA",
    });
    expect(await contarHospedagensDe(r.id)).toBe(1);
  });

  it("recusa antes da entrada e aceita chegada atrasada", async () => {
    const futura = await novaReserva({ entrada: amanha, saida: adicionarDias(amanha, 1) });
    await expect(fazerCheckin(a, { reservaId: futura.id, acompanhantes: [] })).rejects.toMatchObject({
      codigo: "FORA_DO_PERIODO",
    });
    const r = await novaReserva({ entrada: hoje, saida: adicionarDias(hoje, 3) });
    // Simula a chegada um dia depois da entrada prevista.
    const { reservas } = await import("@/modules/reservas/schema");
    await db.update(reservas).set({ entrada: adicionarDias(hoje, -1) }).where(eq(reservas.id, r.id));
    await expect(fazerCheckin(a, { reservaId: r.id, acompanhantes: [] })).resolves.toBeDefined();
  });

  it("quarto em limpeza exige a permissão específica", async () => {
    const quarto = await novoQuarto();
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha });
    await marcarEmLimpeza(db, quarto.id);
    await expect(fazerCheckin(a, { reservaId: r.id, acompanhantes: [] })).rejects.toMatchObject({
      codigo: "QUARTO_EM_LIMPEZA",
    });
    await expect(
      fazerCheckin(atorCom("hospedagens.checkin", "hospedagens.checkin_quarto_em_limpeza"), {
        reservaId: r.id,
        acompanhantes: [],
      }),
    ).resolves.toBeDefined();
  });

  it("recusa quarto ainda ocupado por hóspede que não saiu", async () => {
    const quarto = await novoQuarto();
    const anterior = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha });
    await fazerCheckin(a, { reservaId: anterior.id, acompanhantes: [] });
    // O hóspede anterior devia ter saído hoje e ainda está no quarto.
    const { reservas, alocacoes } = await import("@/modules/reservas/schema");
    await db.update(reservas).set({ entrada: adicionarDias(hoje, -2), saida: hoje }).where(eq(reservas.id, anterior.id));
    await db.update(alocacoes).set({ entrada: adicionarDias(hoje, -2), saida: hoje }).where(eq(alocacoes.id, anterior.alocacaoId));
    const nova = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha });
    await expect(fazerCheckin(a, { reservaId: nova.id, acompanhantes: [] })).rejects.toMatchObject({
      codigo: "QUARTO_OCUPADO",
    });
  });

  it("recusa acompanhantes além da capacidade e sem nome", async () => {
    const categoria = await novaCategoria({ capacidade: 2 });
    const quarto = await novoQuarto({ categoriaId: categoria.id });
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha });
    await expect(
      fazerCheckin(a, { reservaId: r.id, acompanhantes: [{ nome: "A" }, { nome: "B" }] }),
    ).rejects.toMatchObject({ codigo: "CAPACIDADE_EXCEDIDA" });
    await expect(fazerCheckin(a, { reservaId: r.id, acompanhantes: [{ nome: " " }] })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
  });

  it("exige permissão", async () => {
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    await expect(fazerCheckin(atorCom(), { reservaId: r.id, acompanhantes: [] })).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("checkinSemReserva", () => {
  it("cria reserva e hospedagem juntas", async () => {
    const titular = await novoHospede({ cpf: cpfValido() });
    const quarto = await novoQuarto();
    const ator = atorCom("reservas.criar", "hospedagens.checkin", "reservas.ver");
    const h = await checkinSemReserva(ator, {
      titularId: titular.id,
      quartoId: quarto.id,
      saida: amanha,
      numeroHospedes: 1,
      acompanhantes: [],
    });
    expect(await obterReserva(ator, h.reservaId)).toMatchObject({ situacao: "em_hospedagem", entrada: hoje });
  });

  it("sem documento, não deixa reserva solta", async () => {
    const titular = await novoHospede();
    const quarto = await novoQuarto();
    const ator = atorCom("reservas.criar", "hospedagens.checkin");
    await expect(
      checkinSemReserva(ator, { titularId: titular.id, quartoId: quarto.id, saida: amanha, numeroHospedes: 1, acompanhantes: [] }),
    ).rejects.toMatchObject({ codigo: "HOSPEDE_SEM_DOCUMENTO" });
    await expect(novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha })).resolves.toBeDefined();
  });

  it("precisa das duas permissões", async () => {
    const titular = await novoHospede({ cpf: cpfValido() });
    const quarto = await novoQuarto();
    await expect(
      checkinSemReserva(atorCom("hospedagens.checkin"), {
        titularId: titular.id,
        quartoId: quarto.id,
        saida: amanha,
        numeroHospedes: 1,
        acompanhantes: [],
      }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});
