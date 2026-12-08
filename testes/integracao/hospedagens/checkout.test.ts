// O que é: testes do check-out, das listas do dia e do painel de quartos.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { auditoria } from "@/modules/acesso/schema";
import {
  chegadasDe,
  fazerCheckin,
  fazerCheckout,
  listarHospedagens,
  painelQuartos,
  saidasAtrasadas,
  saidasDe,
} from "@/modules/hospedagens/service";
import { marcarEmLimpeza, obterQuarto } from "@/modules/quartos/service";
import { alocacoes, reservaNoites, reservas } from "@/modules/reservas/schema";
import { criarBloqueio, obterNoites, obterReserva } from "@/modules/reservas/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaReserva, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom(
  "hospedagens.ver",
  "hospedagens.checkin",
  "hospedagens.checkout",
  "hospedagens.checkout_com_saldo",
  "reservas.ver",
  "quartos.ver",
);
const hoje = hojeBrasil();
const amanha = adicionarDias(hoje, 1);

beforeEach(limparBanco);

// Faz a reserva parecer ter começado alguns dias antes, com as noites correspondentes.
async function recuarEntrada(reserva: { id: string; alocacaoId: string }, dias: number, saida?: string) {
  const entrada = adicionarDias(hoje, -dias);
  const valores = { entrada, ...(saida ? { saida } : {}) };
  await db.colecao(reservas).atualizar(reserva.id, valores);
  await db.colecao(alocacoes).atualizar(reserva.alocacaoId, valores);
  for (let i = dias; i > 0; i--)
    await db.colecao(reservaNoites).inserir({ reservaId: reserva.id, data: adicionarDias(hoje, -i), valor: 30000 });
  if (saida) {
    await db.colecao(reservaNoites).remover((n) => n.reservaId === reserva.id);
    for (let d = entrada; d < saida; d = adicionarDias(d, 1))
      await db.colecao(reservaNoites).inserir({ reservaId: reserva.id, data: d, valor: 30000 });
  }
}

async function hospedado(campos: { quartoId?: string; saida?: string } = {}) {
  const r = await novaReserva({ entrada: hoje, saida: campos.saida ?? adicionarDias(hoje, 3), quartoId: campos.quartoId });
  const h = await fazerCheckin(a, { reservaId: r.id, acompanhantes: [] });
  return { r, h };
}

describe("fazerCheckout", () => {
  it("conclui a reserva, manda o quarto para limpeza e não repete", async () => {
    const quarto = await novoQuarto();
    const { r, h } = await hospedado({ quartoId: quarto.id, saida: amanha });
    await fazerCheckout(a, { hospedagemId: h.id });
    expect((await obterReserva(a, r.id)).situacao).toBe("concluida");
    expect((await obterReserva(a, r.id)).encerradaEm).not.toBeNull();
    expect((await obterQuarto(db, quarto.id)).situacao).toBe("limpeza");
    await expect(fazerCheckout(a, { hospedagemId: h.id })).rejects.toMatchObject({ codigo: "HOSPEDAGEM_ENCERRADA" });
  });

  it("saída antecipada remove as noites não usadas e libera o quarto", async () => {
    const quarto = await novoQuarto();
    const { r, h } = await hospedado({ quartoId: quarto.id });
    await recuarEntrada(r, 1, adicionarDias(hoje, 2));
    await fazerCheckout(a, { hospedagemId: h.id });
    expect((await obterNoites(db, r.id)).map((n) => n.data)).toEqual([adicionarDias(hoje, -1)]);
    await expect(novaReserva({ quartoId: quarto.id, entrada: hoje, saida: adicionarDias(hoje, 2) })).resolves.toBeDefined();
  });

  it("check-out no mesmo dia do check-in mantém uma noite", async () => {
    const { r, h } = await hospedado();
    await fazerCheckout(a, { hospedagemId: h.id });
    expect((await obterNoites(db, r.id)).map((n) => n.data)).toEqual([hoje]);
  });

  it("manter as noites não usadas exige permissão e fica na auditoria", async () => {
    const { r, h } = await hospedado();
    await expect(
      fazerCheckout(a, { hospedagemId: h.id, manterNoitesNaoUsadas: true }),
    ).rejects.toBeInstanceOf(ErroPermissao);
    await fazerCheckout(atorCom("hospedagens.checkout", "hospedagens.checkout_com_saldo", "reservas.ajustar_valor"), {
      hospedagemId: h.id,
      manterNoitesNaoUsadas: true,
    });
    expect((await obterNoites(db, r.id)).length).toBe(3);
    // O check-out com saldo grava outra auditoria logo depois; procura esta pela ação.
    expect(await db.colecao(auditoria).buscar((x) => x.acao === "hospedagem.manteve_noites")).toMatchObject({
      entidadeId: r.id,
    });
  });

  it("exige permissão", async () => {
    const { h } = await hospedado();
    await expect(fazerCheckout(atorCom(), { hospedagemId: h.id })).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("painel e listas do dia", () => {
  it("mostra o status de cada quarto pela prioridade", async () => {
    const qOcupado = await novoQuarto({ numero: "1" });
    await hospedado({ quartoId: qOcupado.id });
    const qChegada = await novoQuarto({ numero: "2" });
    const chegada = await novaReserva({ quartoId: qChegada.id, entrada: hoje, saida: amanha, titular: { nome: "Bia" } });
    const qLimpeza = await novoQuarto({ numero: "3" });
    await novaReserva({ quartoId: qLimpeza.id, entrada: hoje, saida: amanha });
    await marcarEmLimpeza(db, qLimpeza.id);
    const qBloqueado = await novoQuarto({ numero: "4" });
    await criarBloqueio(atorCom("quartos.bloquear"), { quartoId: qBloqueado.id, inicio: hoje, fim: hoje, motivo: "Vazamento" });
    const qLivre = await novoQuarto({ numero: "5" });

    const p = await painelQuartos(a, hoje);
    const de = (id: string) => p.find((x) => x.quartoId === id)!;
    expect(de(qOcupado.id).status).toBe("ocupado");
    expect(de(qChegada.id)).toMatchObject({ status: "reservado", chegadaHoje: true, reservaId: chegada.id, hospede: "Bia" });
    expect(de(qLimpeza.id)).toMatchObject({ status: "limpeza", chegadaHoje: true });
    expect(de(qBloqueado.id)).toMatchObject({ status: "manutencao", motivoBloqueio: "Vazamento" });
    expect(de(qLivre.id).status).toBe("disponivel");
    expect(p.map((x) => x.numero)).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("saída atrasada aparece no alerta e o quarto continua ocupado", async () => {
    const { r, h } = await hospedado();
    await recuarEntrada(r, 2, adicionarDias(hoje, -1));
    expect((await saidasAtrasadas(a, hoje)).map((x) => x.hospedagemId)).toEqual([h.id]);
    expect((await painelQuartos(a, hoje)).find((x) => x.quartoId === r.quartoId)!.status).toBe("ocupado");
  });

  it("lista chegadas, saídas e hospedagens", async () => {
    const chegando = await novaReserva({ entrada: hoje, saida: amanha });
    const { r, h } = await hospedado({ saida: amanha });
    expect((await chegadasDe(a, hoje)).map((x) => x.reservaId)).toEqual([chegando.id]);
    expect((await saidasDe(a, amanha)).map((x) => x.hospedagemId)).toEqual([h.id]);
    const lista = await listarHospedagens(a, { ativas: true, pagina: 1 });
    expect(lista.itens.map((i) => i.reservaId)).toEqual([r.id]);
  });

  it("exige permissão", async () => {
    await expect(painelQuartos(atorCom(), hoje)).rejects.toBeInstanceOf(ErroPermissao);
    await expect(listarHospedagens(atorCom(), { pagina: 1 })).rejects.toBeInstanceOf(ErroPermissao);
  });
});
