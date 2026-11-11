// O que é: testes dos problemas apontados na revisão da fase 3 e das permissões que faltavam.
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import {
  chegadasDe,
  fazerCheckin,
  fazerCheckout,
  saidasAtrasadas,
  saidasDe,
} from "@/modules/hospedagens/service";
import { marcarEmLimpeza, salvarCategoria } from "@/modules/quartos/service";
import { alocacoes, reservas } from "@/modules/reservas/schema";
import {
  alocacoesFuturas,
  alterarDatas,
  bloqueiosFuturos,
  confirmarReserva,
  criarBloqueio,
  encerrarBloqueio,
  listarReservas,
  mapaReservas,
  marcarNaoCompareceu,
  obterNoites,
  obterReserva,
  trocarQuarto,
} from "@/modules/reservas/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoQuarto } from "@testes/apoio/fabricas";

const recepcao = atorCom(
  "reservas.ver",
  "reservas.criar",
  "reservas.editar",
  "hospedagens.checkin",
  "hospedagens.checkout",
  "hospedagens.checkout_com_saldo",
  "quartos.ver",
);
const hoje = hojeBrasil();
const amanha = adicionarDias(hoje, 1);

beforeEach(limparBanco);

// Faz a hospedagem parecer ter começado antes e já ter passado da saída prevista.
async function atrasar(reserva: { id: string; alocacaoId: string }) {
  const periodo = { entrada: adicionarDias(hoje, -3), saida: adicionarDias(hoje, -1) };
  await db.update(reservas).set(periodo).where(eq(reservas.id, reserva.id));
  await db.update(alocacoes).set(periodo).where(eq(alocacoes.id, reserva.alocacaoId));
}

describe("check-out com saída atrasada", () => {
  it("recusa o check-out até a estadia ser prorrogada para hoje", async () => {
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    const h = await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await atrasar(r);
    await expect(fazerCheckout(recepcao, { hospedagemId: h.id })).rejects.toMatchObject({
      codigo: "SAIDA_ATRASADA",
    });
    await alterarDatas(recepcao, { reservaId: r.id, entrada: adicionarDias(hoje, -3), saida: hoje });
    expect((await obterNoites(db, r.id)).map((n) => n.data)).toContain(adicionarDias(hoje, -1));
    await fazerCheckout(recepcao, { hospedagemId: h.id });
    expect((await obterReserva(recepcao, r.id)).situacao).toBe("concluida");
  });

  it("em hospedagem, saída antes de hoje continua recusada", async () => {
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await atrasar(r);
    await expect(
      alterarDatas(recepcao, { reservaId: r.id, entrada: adicionarDias(hoje, -3), saida: adicionarDias(hoje, -2) }),
    ).rejects.toMatchObject({ codigo: "SAIDA_NO_PASSADO" });
  });
});

describe("troca de quarto com o hóspede no quarto", () => {
  it("recusa quarto ainda ocupado por outro hóspede", async () => {
    const destino = await novoQuarto();
    const outro = await novaReserva({ quartoId: destino.id, entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: outro.id, acompanhantes: [] });
    await atrasar(outro);
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await expect(trocarQuarto(recepcao, { reservaId: r.id, quartoId: destino.id })).rejects.toMatchObject({
      codigo: "QUARTO_OCUPADO",
    });
  });

  it("quarto em limpeza exige a mesma permissão do check-in", async () => {
    const destino = await novoQuarto();
    await marcarEmLimpeza(db, destino.id);
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await expect(trocarQuarto(recepcao, { reservaId: r.id, quartoId: destino.id })).rejects.toMatchObject({
      codigo: "QUARTO_EM_LIMPEZA",
    });
    await expect(
      trocarQuarto(atorCom("reservas.editar", "hospedagens.checkin_quarto_em_limpeza"), {
        reservaId: r.id,
        quartoId: destino.id,
      }),
    ).resolves.toBeUndefined();
  });

  it("move o hóspede: o quarto antigo vai para limpeza", async () => {
    const antigo = await novoQuarto();
    const novo = await novoQuarto();
    const r = await novaReserva({ quartoId: antigo.id, entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await trocarQuarto(recepcao, { reservaId: r.id, quartoId: novo.id });
    const { obterQuarto } = await import("@/modules/quartos/service");
    expect((await obterQuarto(db, antigo.id)).situacao).toBe("limpeza");
    expect((await obterReserva(recepcao, r.id)).quartoId).toBe(novo.id);
  });
});

describe("categoria desativada", () => {
  it("sai da venda", async () => {
    const categoria = await novaCategoria();
    const quarto = await novoQuarto({ categoriaId: categoria.id });
    await salvarCategoria(atorCom("quartos.configurar"), { ...categoria, ativa: false });
    await expect(novaReserva({ quartoId: quarto.id })).rejects.toMatchObject({ codigo: "CATEGORIA_INATIVA" });
  });
});

describe("alocacoesFuturas", () => {
  it("inclui hóspede ainda no quarto depois da saída prevista", async () => {
    const quarto = await novoQuarto();
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: amanha });
    await fazerCheckin(recepcao, { reservaId: r.id, acompanhantes: [] });
    await atrasar(r);
    expect((await alocacoesFuturas(db, { quartoId: quarto.id })).map((x) => x.reservaId)).toEqual([r.id]);
  });
});

describe("bloqueios futuros", () => {
  it("lista e permite cancelar um bloqueio que ainda não começou", async () => {
    const quarto = await novoQuarto();
    const gerente = atorCom("quartos.ver", "quartos.bloquear");
    const { id } = await criarBloqueio(gerente, {
      quartoId: quarto.id,
      inicio: adicionarDias(hoje, 5),
      fim: adicionarDias(hoje, 6),
      motivo: "Pintura",
    });
    expect(await bloqueiosFuturos(gerente)).toEqual([
      { id, quartoId: quarto.id, inicio: adicionarDias(hoje, 5), fim: adicionarDias(hoje, 6), motivo: "Pintura" },
    ]);
    await encerrarBloqueio(gerente, id);
    expect(await bloqueiosFuturos(gerente)).toEqual([]);
  });
});

describe("permissões que faltavam", () => {
  it("cada operação recusa quem não tem a permissão", async () => {
    const sem = atorCom();
    const r = await novaReserva({ entrada: hoje, saida: amanha });
    const quarto = await novoQuarto();
    const { id: bloqueioId } = await criarBloqueio(atorCom("quartos.bloquear"), {
      quartoId: quarto.id,
      inicio: hoje,
      fim: hoje,
      motivo: "x",
    });
    for (const chamada of [
      () => confirmarReserva(sem, r.id),
      () => obterReserva(sem, r.id),
      () => listarReservas(sem, { pagina: 1 }),
      () => mapaReservas(sem, hoje, amanha),
      () => alterarDatas(sem, { reservaId: r.id, entrada: hoje, saida: adicionarDias(hoje, 2) }),
      () => trocarQuarto(sem, { reservaId: r.id, quartoId: quarto.id }),
      () => marcarNaoCompareceu(sem, r.id),
      () => encerrarBloqueio(sem, bloqueioId),
      () => bloqueiosFuturos(sem),
      () => saidasAtrasadas(sem, hoje),
      () => saidasDe(sem, hoje),
      () => chegadasDe(sem, hoje),
    ])
      await expect(chamada()).rejects.toBeInstanceOf(ErroPermissao);
  });
});
