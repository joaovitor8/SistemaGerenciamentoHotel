// O que é: testes de criação, consulta, lista e mapa de reservas.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/lib/erros";
import { salvarCategoria, salvarQuarto } from "@/modules/quartos/service";
import {
  confirmarReserva,
  criarReserva,
  listarReservas,
  mapaReservas,
  obterNoites,
  obterReserva,
} from "@/modules/reservas/service";
import { contarReservas } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoHospede, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom("reservas.ver", "reservas.criar", "reservas.editar");
const admin = atorCom("quartos.configurar");
const hoje = hojeBrasil();
const amanha = adicionarDias(hoje, 1);
const depois = adicionarDias(hoje, 2);

beforeEach(limparBanco);

async function base() {
  const categoria = await novaCategoria({ capacidade: 2, valorBase: 30000 });
  const quarto = await novoQuarto({ categoriaId: categoria.id, numero: "12" });
  const titular = await novoHospede({ nome: "Ana Lima" });
  return {
    categoria,
    quarto,
    titular,
    dados: {
      titularId: titular.id,
      quartoId: quarto.id,
      entrada: amanha,
      saida: depois,
      numeroHospedes: 2,
      situacao: "pendente" as const,
    },
  };
}

describe("criarReserva", () => {
  it("grava as noites com o valor da época, que não muda com a tabela", async () => {
    const { categoria, dados } = await base();
    const r = await criarReserva(a, dados);
    expect(r.situacao).toBe("pendente");
    expect(await obterNoites(db, r.id)).toEqual([{ data: amanha, valor: 30000 }]);
    await salvarCategoria(admin, { ...categoria, valorBase: 99999 });
    expect((await obterNoites(db, r.id))[0].valor).toBe(30000);
  });

  it("aceita entrada hoje e recusa datas inválidas, passado e excesso de pessoas", async () => {
    const { dados } = await base();
    await expect(criarReserva(a, { ...dados, entrada: amanha, saida: amanha })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(criarReserva(a, { ...dados, entrada: "2027-02-30", saida: "2027-03-02" })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await expect(
      criarReserva(a, { ...dados, entrada: adicionarDias(hoje, -1), saida: amanha }),
    ).rejects.toMatchObject({ codigo: "ENTRADA_NO_PASSADO" });
    await expect(criarReserva(a, { ...dados, numeroHospedes: 3 })).rejects.toMatchObject({
      codigo: "CAPACIDADE_EXCEDIDA",
    });
    await expect(criarReserva(a, { ...dados, numeroHospedes: 0 })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(criarReserva(a, { ...dados, entrada: hoje, saida: amanha })).resolves.toBeDefined();
  });

  it("recusa quarto inativo e titular ou quarto inexistentes", async () => {
    const { quarto, categoria, dados } = await base();
    await salvarQuarto(admin, { id: quarto.id, numero: "12", categoriaId: categoria.id, ativo: false });
    await expect(criarReserva(a, dados)).rejects.toMatchObject({ codigo: "QUARTO_INATIVO" });
    const vazio = "00000000-0000-0000-0000-000000000000";
    await expect(criarReserva(a, { ...dados, titularId: vazio })).rejects.toBeInstanceOf(ErroNaoEncontrado);
    await expect(criarReserva(a, { ...dados, quartoId: vazio })).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });

  it("conflito não deixa nada gravado", async () => {
    const { dados } = await base();
    await criarReserva(a, dados);
    const antes = await contarReservas();
    await expect(criarReserva(a, dados)).rejects.toMatchObject({ codigo: "QUARTO_INDISPONIVEL" });
    expect(await contarReservas()).toBe(antes);
  });

  it("exige permissão", async () => {
    const { dados } = await base();
    await expect(criarReserva(atorCom("reservas.ver"), dados)).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("consultas", () => {
  it("obtém a reserva com titular, quarto e noites", async () => {
    const { dados } = await base();
    const r = await criarReserva(a, { ...dados, saida: adicionarDias(amanha, 2) });
    expect(await obterReserva(a, r.id)).toMatchObject({
      id: r.id,
      titular: { nome: "Ana Lima" },
      quarto: { numero: "12" },
      total: 60000,
      noites: [{ data: amanha }, { data: adicionarDias(amanha, 1) }],
    });
    await expect(obterReserva(a, "nao-e-uuid")).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });

  it("confirma uma reserva pendente", async () => {
    const r = await novaReserva();
    await confirmarReserva(a, r.id);
    expect((await obterReserva(a, r.id)).situacao).toBe("confirmada");
    await expect(confirmarReserva(a, r.id)).rejects.toMatchObject({ codigo: "SITUACAO_INVALIDA" });
  });

  it("lista com filtro por situação e busca pelo titular sem acento", async () => {
    const r = await novaReserva({ titular: { nome: "João Souza" } });
    await novaReserva({ titular: { nome: "Maria" }, situacao: "confirmada" });
    expect((await listarReservas(a, { termo: "joao", pagina: 1 })).itens.map((i) => i.id)).toEqual([r.id]);
    expect((await listarReservas(a, { situacao: "confirmada", pagina: 1 })).total).toBe(1);
  });

  it("monta o mapa com reservas e bloqueios do período", async () => {
    const { quarto, dados } = await base();
    const r = await criarReserva(a, dados);
    const m = await mapaReservas(a, hoje, adicionarDias(hoje, 7));
    const linha = m.quartos.find((l) => l.quartoId === quarto.id)!;
    expect(linha.numero).toBe("12");
    expect(linha.blocos[0]).toMatchObject({ tipo: "reserva", reservaId: r.id, entrada: amanha, titular: "Ana Lima" });
    expect((await mapaReservas(a, adicionarDias(hoje, 10), adicionarDias(hoje, 12))).quartos[0].blocos).toEqual([]);
  });
});
