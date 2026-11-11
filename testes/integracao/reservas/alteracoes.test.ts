// O que é: testes de alteração, cancelamento e bloqueios de reservas.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import {
  ajustarValorNoite,
  alocacoesFuturas,
  alterarDatas,
  cancelarReserva,
  criarBloqueio,
  criarReserva,
  encerrarBloqueio,
  encurtarEstadia,
  marcarEmHospedagem,
  marcarNaoCompareceu,
  obterNoites,
  obterReserva,
  trocarQuarto,
} from "@/modules/reservas/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom("reservas.ver", "reservas.criar", "reservas.editar", "reservas.cancelar");
const gerente = atorCom("reservas.ver", "reservas.ajustar_valor", "quartos.bloquear");
const hoje = hojeBrasil();
const dia1 = adicionarDias(hoje, 1);
const dia2 = adicionarDias(hoje, 2);
const dia3 = adicionarDias(hoje, 3);

beforeEach(limparBanco);

async function reservaDeUmaNoite() {
  const categoria = await novaCategoria({ capacidade: 2, valorBase: 30000 });
  const quarto = await novoQuarto({ categoriaId: categoria.id });
  const r = await novaReserva({ quartoId: quarto.id, entrada: dia1, saida: dia2, numeroHospedes: 2 });
  return { categoria, quarto, r };
}

describe("alterarDatas", () => {
  it("mantém as noites que ficam, calcula as novas e remove as que saem", async () => {
    const { r } = await reservaDeUmaNoite();
    await ajustarValorNoite(gerente, { reservaId: r.id, data: dia1, valor: 11111, motivo: "cortesia" });
    await alterarDatas(a, { reservaId: r.id, entrada: dia1, saida: dia3 });
    expect(await obterNoites(db, r.id)).toEqual([
      { data: dia1, valor: 11111 },
      { data: dia2, valor: 30000 },
    ]);
    await alterarDatas(a, { reservaId: r.id, entrada: dia2, saida: dia3 });
    expect((await obterNoites(db, r.id)).map((n) => n.data)).toEqual([dia2]);
    expect(await obterReserva(a, r.id)).toMatchObject({ entrada: dia2, saida: dia3 });
  });

  it("recusa conflito, data inválida e entrada no passado", async () => {
    const { quarto, r } = await reservaDeUmaNoite();
    await novaReserva({ quartoId: quarto.id, entrada: dia2, saida: dia3 });
    await expect(alterarDatas(a, { reservaId: r.id, entrada: dia1, saida: dia3 })).rejects.toMatchObject({
      codigo: "QUARTO_INDISPONIVEL",
    });
    await expect(alterarDatas(a, { reservaId: r.id, entrada: dia2, saida: dia1 })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await expect(
      alterarDatas(a, { reservaId: r.id, entrada: adicionarDias(hoje, -1), saida: dia2 }),
    ).rejects.toMatchObject({ codigo: "ENTRADA_NO_PASSADO" });
  });

  it("em hospedagem, só a saída muda", async () => {
    const quarto = await novoQuarto();
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: dia1 });
    await marcarEmHospedagem(db, r.id);
    await alterarDatas(a, { reservaId: r.id, entrada: hoje, saida: dia2 });
    expect((await obterNoites(db, r.id)).length).toBe(2);
    await expect(alterarDatas(a, { reservaId: r.id, entrada: dia1, saida: dia2 })).rejects.toMatchObject({
      codigo: "ENTRADA_FIXA",
    });
  });
});

describe("trocarQuarto", () => {
  it("mantém os valores e confere capacidade e conflito", async () => {
    const { r } = await reservaDeUmaNoite();
    const outraCategoria = await novaCategoria({ capacidade: 2, valorBase: 50000 });
    const outro = await novoQuarto({ categoriaId: outraCategoria.id });
    await trocarQuarto(a, { reservaId: r.id, quartoId: outro.id });
    expect((await obterReserva(a, r.id)).quartoId).toBe(outro.id);
    expect((await obterNoites(db, r.id))[0].valor).toBe(30000);

    const pequena = await novaCategoria({ capacidade: 1 });
    const quartoPequeno = await novoQuarto({ categoriaId: pequena.id });
    await expect(trocarQuarto(a, { reservaId: r.id, quartoId: quartoPequeno.id })).rejects.toMatchObject({
      codigo: "CAPACIDADE_EXCEDIDA",
    });
    const ocupado = await novoQuarto({ categoriaId: outraCategoria.id });
    await novaReserva({ quartoId: ocupado.id, entrada: dia1, saida: dia2 });
    await expect(trocarQuarto(a, { reservaId: r.id, quartoId: ocupado.id })).rejects.toMatchObject({
      codigo: "QUARTO_INDISPONIVEL",
    });
  });
});

describe("ajustarValorNoite", () => {
  it("exige permissão e motivo, aceita cortesia e registra na auditoria", async () => {
    const { r } = await reservaDeUmaNoite();
    await expect(
      ajustarValorNoite(atorCom(), { reservaId: r.id, data: dia1, valor: 1, motivo: "x" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
    await expect(
      ajustarValorNoite(gerente, { reservaId: r.id, data: dia1, valor: 1, motivo: " " }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      ajustarValorNoite(gerente, { reservaId: r.id, data: dia3, valor: 1, motivo: "x" }),
    ).rejects.toMatchObject({ codigo: "NOITE_INEXISTENTE" });
    await ajustarValorNoite(gerente, { reservaId: r.id, data: dia1, valor: 0, motivo: "cortesia" });
    expect((await obterNoites(db, r.id))[0].valor).toBe(0);
    expect(await ultimaAuditoria()).toMatchObject({
      acao: "reserva.ajuste_valor",
      entidadeId: r.id,
      antes: { data: dia1, valor: 30000 },
      depois: { data: dia1, valor: 0, motivo: "cortesia" },
    });
  });
});

describe("cancelarReserva e não comparecimento", () => {
  it("cancelar libera o quarto, grava o encerramento e não repete", async () => {
    const { quarto, r } = await reservaDeUmaNoite();
    await expect(cancelarReserva(a, { reservaId: r.id, motivo: "" })).rejects.toBeInstanceOf(ErroValidacao);
    await cancelarReserva(a, { reservaId: r.id, motivo: "desistiu" });
    const depois = await obterReserva(a, r.id);
    expect(depois).toMatchObject({ situacao: "cancelada", motivoEncerramento: "desistiu" });
    expect(depois.encerradaEm).not.toBeNull();
    await expect(novaReserva({ quartoId: quarto.id, entrada: dia1, saida: dia2 })).resolves.toBeDefined();
    await expect(cancelarReserva(a, { reservaId: r.id, motivo: "de novo" })).rejects.toMatchObject({
      codigo: "SITUACAO_INVALIDA",
    });
    expect(await ultimaAuditoria()).toMatchObject({ acao: "reserva.cancelada", entidadeId: r.id });
  });

  it("não comparecimento só a partir da entrada", async () => {
    const futura = await novaReserva({ entrada: dia1, saida: dia2 });
    await expect(marcarNaoCompareceu(a, futura.id)).rejects.toMatchObject({ codigo: "ANTES_DA_ENTRADA" });
    const deHoje = await novaReserva({ entrada: hoje, saida: dia1 });
    await marcarNaoCompareceu(a, deHoje.id);
    expect((await obterReserva(a, deHoje.id)).situacao).toBe("nao_compareceu");
  });

  it("exige permissão de cancelar", async () => {
    const { r } = await reservaDeUmaNoite();
    await expect(
      cancelarReserva(atorCom("reservas.editar"), { reservaId: r.id, motivo: "x" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("bloqueios", () => {
  it("recusa bloqueio sobre reserva e libera ao encerrar", async () => {
    const { quarto } = await reservaDeUmaNoite();
    await expect(
      criarBloqueio(gerente, { quartoId: quarto.id, inicio: dia1, fim: dia1, motivo: "pintura" }),
    ).rejects.toMatchObject({ codigo: "QUARTO_INDISPONIVEL" });
    const { id } = await criarBloqueio(gerente, { quartoId: quarto.id, inicio: dia2, fim: dia3, motivo: "pintura" });
    await expect(novaReserva({ quartoId: quarto.id, entrada: dia3, saida: adicionarDias(dia3, 1) })).rejects.toMatchObject({
      codigo: "QUARTO_INDISPONIVEL",
    });
    await encerrarBloqueio(gerente, id);
    await expect(novaReserva({ quartoId: quarto.id, entrada: dia3, saida: adicionarDias(dia3, 1) })).resolves.toBeDefined();
  });

  it("recusa motivo vazio, fim antes do início e falta de permissão", async () => {
    const quarto = await novoQuarto();
    await expect(
      criarBloqueio(gerente, { quartoId: quarto.id, inicio: dia1, fim: dia1, motivo: "" }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      criarBloqueio(gerente, { quartoId: quarto.id, inicio: dia2, fim: dia1, motivo: "x" }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      criarBloqueio(atorCom(), { quartoId: quarto.id, inicio: dia1, fim: dia1, motivo: "x" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("alocacoesFuturas", () => {
  it("lista reservas atuais e futuras por quarto ou categoria, sem as canceladas", async () => {
    const { categoria, quarto, r } = await reservaDeUmaNoite();
    const cancelada = await novaReserva({ quartoId: quarto.id, entrada: dia2, saida: dia3 });
    await cancelarReserva(a, { reservaId: cancelada.id, motivo: "x" });
    expect(await alocacoesFuturas(db, { quartoId: quarto.id })).toEqual([{ reservaId: r.id, entrada: dia1 }]);
    expect(await alocacoesFuturas(db, { categoriaId: categoria.id })).toEqual([{ reservaId: r.id, entrada: dia1 }]);
  });
});

describe("encurtarEstadia", () => {
  it("remove as noites a partir da nova saída, ou as mantém quando pedido", async () => {
    const quarto = await novoQuarto();
    const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: dia3 });
    await encurtarEstadia(db, r.id, dia1, false);
    expect((await obterNoites(db, r.id)).map((n) => n.data)).toEqual([hoje]);
    const r2 = await novaReserva({ entrada: hoje, saida: dia3 });
    await encurtarEstadia(db, r2.id, dia1, true);
    expect((await obterNoites(db, r2.id)).length).toBe(3);
    await expect(novaReserva({ quartoId: quarto.id, entrada: dia1, saida: dia3 })).resolves.toBeDefined();
  });
});

describe("criarReserva dentro de transação", () => {
  it("aceita uma transação de quem chama", async () => {
    const quarto = await novoQuarto();
    const r = await novaReserva({ quartoId: quarto.id });
    await db.transaction(async (tx) => {
      await expect(
        criarReserva(a, { titularId: r.titularId, quartoId: quarto.id, entrada: dia2, saida: dia3, numeroHospedes: 1, situacao: "pendente" }, tx),
      ).resolves.toBeDefined();
    });
  });
});
