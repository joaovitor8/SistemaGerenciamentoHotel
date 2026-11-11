// O que é: testes de categorias e quartos.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/lib/erros";
import {
  listarCategorias,
  listarQuartos,
  marcarEmLimpeza,
  marcarLimpo,
  marcarSujo,
  obterCategoria,
  obterQuarto,
  obterQuartoPorCodigo,
  salvarCategoria,
  salvarQuarto,
} from "@/modules/quartos/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom("quartos.ver", "quartos.configurar", "quartos.alterar_limpeza");

beforeEach(limparBanco);

describe("categorias", () => {
  it("cria, edita e lista", async () => {
    const { id } = await salvarCategoria(a, { nome: "Luxo", capacidade: 3, valorBase: 35000 });
    await salvarCategoria(a, { id, nome: "Luxo Vista Mar", capacidade: 4, valorBase: 40000 });
    expect(await listarCategorias(a)).toMatchObject([
      { id, nome: "Luxo Vista Mar", capacidade: 4, valorBase: 40000, ativa: true },
    ]);
    expect((await obterCategoria(db, id)).valorBase).toBe(40000);
  });

  it("recusa capacidade e valor inválidos e nome repetido", async () => {
    await expect(salvarCategoria(a, { nome: "S", capacidade: 0, valorBase: 100 })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await expect(salvarCategoria(a, { nome: "S", capacidade: 2, valorBase: -1 })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await expect(salvarCategoria(a, { nome: "S", capacidade: 2, valorBase: 0 })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await salvarCategoria(a, { nome: "Simples", capacidade: 2, valorBase: 100 });
    await expect(
      salvarCategoria(a, { nome: "Simples", capacidade: 2, valorBase: 100 }),
    ).rejects.toMatchObject({ codigo: "CATEGORIA_DUPLICADA" });
  });

  it("exige permissão para configurar", async () => {
    await expect(
      salvarCategoria(atorCom("quartos.ver"), { nome: "X", capacidade: 1, valorBase: 100 }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("quartos", () => {
  it("cria com código de QR aleatório e recusa número repetido", async () => {
    const categoria = await novaCategoria();
    await expect(salvarQuarto(a, { numero: "12", categoriaId: categoria.id })).resolves.toBeDefined();
    await expect(salvarQuarto(a, { numero: " 12 ", categoriaId: categoria.id })).rejects.toMatchObject({
      codigo: "QUARTO_DUPLICADO",
    });
    const q = await novoQuarto();
    expect(q.codigoQr).toMatch(/^[0-9a-f]{32}$/);
    expect(q.codigoQr).not.toBe((await novoQuarto()).codigoQr);
  });

  it("recusa categoria inexistente e número vazio", async () => {
    await expect(
      salvarQuarto(a, { numero: "1", categoriaId: "00000000-0000-0000-0000-000000000000" }),
    ).rejects.toBeInstanceOf(ErroNaoEncontrado);
    const categoria = await novaCategoria();
    await expect(salvarQuarto(a, { numero: " ", categoriaId: categoria.id })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
  });

  it("lista em ordem numérica com a categoria", async () => {
    const categoria = await novaCategoria({ nome: "Duplo" });
    for (const numero of ["10", "2", "1"]) await salvarQuarto(a, { numero, categoriaId: categoria.id });
    const lista = await listarQuartos(a);
    expect(lista.map((q) => q.numero)).toEqual(["1", "2", "10"]);
    expect(lista[0].categoria).toBe("Duplo");
  });

  it("edita e desativa mantendo o código do QR", async () => {
    const q = await novoQuarto({ numero: "5" });
    const outra = await novaCategoria({ nome: "Outra" });
    await salvarQuarto(a, { id: q.id, numero: "5A", categoriaId: outra.id, ativo: false });
    expect(await obterQuarto(db, q.id)).toMatchObject({
      numero: "5A",
      categoriaId: outra.id,
      ativo: false,
      codigoQr: q.codigoQr,
    });
  });

  it("encontra pelo código do QR", async () => {
    const q = await novoQuarto();
    expect((await obterQuartoPorCodigo(a, q.codigoQr)).id).toBe(q.id);
    await expect(obterQuartoPorCodigo(a, "inexistente")).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });

  it("controla a limpeza", async () => {
    const q = await novoQuarto();
    await marcarEmLimpeza(db, q.id);
    expect((await obterQuarto(db, q.id)).situacao).toBe("limpeza");
    await marcarLimpo(a, q.id);
    expect((await obterQuarto(db, q.id)).situacao).toBe("livre");
    await marcarSujo(a, q.id);
    expect((await obterQuarto(db, q.id)).situacao).toBe("limpeza");
    await expect(marcarLimpo(atorCom("quartos.ver"), q.id)).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("casos extras", () => {
  it("recusa diária acima de R$ 1.000.000,00 com mensagem", async () => {
    await expect(
      salvarCategoria(a, { nome: "Cara", capacidade: 2, valorBase: 9_999_999_900 }),
    ).rejects.toMatchObject({ campos: { valorBase: "Informe um valor até R$ 1.000.000,00." } });
  });

  it("exige permissão em cada operação", async () => {
    const q = await novoQuarto();
    const sem = atorCom();
    for (const chamada of [
      () => listarCategorias(sem),
      () => salvarQuarto(sem, { numero: "1", categoriaId: q.categoriaId }),
      () => listarQuartos(sem),
      () => obterQuartoPorCodigo(sem, q.codigoQr),
      () => marcarSujo(sem, q.id),
    ])
      await expect(chamada()).rejects.toBeInstanceOf(ErroPermissao);
  });
});
