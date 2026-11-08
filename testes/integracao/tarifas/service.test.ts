// O que é: testes de temporadas e do cálculo das diárias.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/lib/erros";
import {
  calcularNoites,
  excluirTemporada,
  listarTemporadas,
  salvarTemporada,
} from "@/modules/tarifas/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria } from "@testes/apoio/fabricas";

const a = atorCom("tarifas.ver", "tarifas.configurar");

beforeEach(limparBanco);

describe("calcularNoites", () => {
  it("usa a temporada só na categoria que tem valor nela", async () => {
    const luxo = await novaCategoria({ valorBase: 35000 });
    const simples = await novaCategoria({ valorBase: 20000 });
    await salvarTemporada(a, {
      nome: "Réveillon",
      inicio: "2026-12-20",
      fim: "2026-12-31",
      valores: [{ categoriaId: luxo.id, valor: 50000 }],
    });
    expect(await calcularNoites(db, luxo.id, "2026-12-19", "2026-12-21")).toEqual([
      { data: "2026-12-19", valor: 35000 },
      { data: "2026-12-20", valor: 50000 },
    ]);
    expect(await calcularNoites(db, simples.id, "2026-12-20", "2026-12-21")).toEqual([
      { data: "2026-12-20", valor: 20000 },
    ]);
  });

  it("atravessa duas temporadas e o fim do ano", async () => {
    const c = await novaCategoria({ valorBase: 10000 });
    await salvarTemporada(a, { nome: "A", inicio: "2026-12-30", fim: "2026-12-31", valores: [{ categoriaId: c.id, valor: 20000 }] });
    await salvarTemporada(a, { nome: "B", inicio: "2027-01-01", fim: "2027-01-01", valores: [{ categoriaId: c.id, valor: 30000 }] });
    expect((await calcularNoites(db, c.id, "2026-12-29", "2027-01-03")).map((n) => n.valor)).toEqual([
      10000, 20000, 20000, 30000, 10000,
    ]);
  });

  it("devolve lista vazia quando a saída não é depois da entrada", async () => {
    const c = await novaCategoria();
    expect(await calcularNoites(db, c.id, "2026-12-20", "2026-12-20")).toEqual([]);
  });

  it("lança não encontrado para categoria inexistente", async () => {
    await expect(
      calcularNoites(db, "00000000-0000-0000-0000-000000000000", "2026-12-20", "2026-12-21"),
    ).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });
});

describe("salvarTemporada", () => {
  it("recusa sobreposição, inclusive no último dia", async () => {
    await salvarTemporada(a, { nome: "Réveillon", inicio: "2026-12-20", fim: "2026-12-31", valores: [] });
    await expect(
      salvarTemporada(a, { nome: "B", inicio: "2026-12-31", fim: "2027-01-05", valores: [] }),
    ).rejects.toMatchObject({ codigo: "TEMPORADA_SOBREPOSTA", message: expect.stringContaining("Réveillon") });
    await expect(
      salvarTemporada(a, { nome: "C", inicio: "2027-01-01", fim: "2027-01-05", valores: [] }),
    ).resolves.toBeDefined();
  });

  it("aceita só uma de duas temporadas criadas ao mesmo tempo", async () => {
    const r = await Promise.allSettled([
      salvarTemporada(a, { nome: "C", inicio: "2027-03-01", fim: "2027-03-05", valores: [] }),
      salvarTemporada(a, { nome: "D", inicio: "2027-03-03", fim: "2027-03-08", valores: [] }),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const recusa = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(recusa.reason).toMatchObject({ codigo: "TEMPORADA_SOBREPOSTA" });
  });

  it("recusa datas invertidas, valores inválidos e categoria repetida", async () => {
    const c = await novaCategoria();
    for (const entrada of [
      { nome: "E", inicio: "2027-05-05", fim: "2027-05-01", valores: [] },
      { nome: "", inicio: "2027-05-01", fim: "2027-05-02", valores: [] },
      { nome: "F", inicio: "05/01/2027", fim: "2027-05-02", valores: [] },
      { nome: "G", inicio: "2027-05-01", fim: "2027-05-02", valores: [{ categoriaId: c.id, valor: 0 }] },
      {
        nome: "H",
        inicio: "2027-05-01",
        fim: "2027-05-02",
        valores: [
          { categoriaId: c.id, valor: 100 },
          { categoriaId: c.id, valor: 200 },
        ],
      },
    ])
      await expect(salvarTemporada(a, entrada)).rejects.toBeInstanceOf(ErroValidacao);
  });

  it("edita mudando datas e valores sem conflitar consigo mesma", async () => {
    const c = await novaCategoria();
    const { id } = await salvarTemporada(a, {
      nome: "Carnaval",
      inicio: "2027-02-06",
      fim: "2027-02-10",
      valores: [{ categoriaId: c.id, valor: 40000 }],
    });
    await salvarTemporada(a, {
      id,
      nome: "Carnaval 2027",
      inicio: "2027-02-05",
      fim: "2027-02-10",
      valores: [{ categoriaId: c.id, valor: 45000 }],
    });
    expect(await listarTemporadas(a)).toMatchObject([
      { id, nome: "Carnaval 2027", inicio: "2027-02-05", valores: [{ categoriaId: c.id, valor: 45000 }] },
    ]);
  });

  it("exige permissão para configurar", async () => {
    await expect(
      salvarTemporada(atorCom("tarifas.ver"), { nome: "X", inicio: "2027-01-01", fim: "2027-01-02", valores: [] }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("excluirTemporada", () => {
  it("exclui e libera o período", async () => {
    const { id } = await salvarTemporada(a, { nome: "X", inicio: "2027-07-01", fim: "2027-07-31", valores: [] });
    await excluirTemporada(a, id);
    expect(await listarTemporadas(a)).toEqual([]);
    await expect(
      salvarTemporada(a, { nome: "Y", inicio: "2027-07-10", fim: "2027-07-20", valores: [] }),
    ).resolves.toBeDefined();
  });
});

describe("casos extras", () => {
  it("recusa diária de temporada acima de R$ 1.000.000,00", async () => {
    const c = await novaCategoria();
    await expect(
      salvarTemporada(a, {
        nome: "X",
        inicio: "2027-08-01",
        fim: "2027-08-02",
        valores: [{ categoriaId: c.id, valor: 9_999_999_900 }],
      }),
    ).rejects.toBeInstanceOf(ErroValidacao);
  });

  it("exige permissão em cada operação", async () => {
    const sem = atorCom();
    await expect(excluirTemporada(sem, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(
      ErroPermissao,
    );
    await expect(listarTemporadas(sem)).rejects.toBeInstanceOf(ErroPermissao);
  });
});
