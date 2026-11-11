// O que é: testes de despesas e da saída de dinheiro do caixa.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { hojeBrasil } from "@/lib/datas";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import {
  criarDespesa,
  listarCategoriasDespesa,
  listarDespesas,
  pagarDespesa,
  salvarCategoriaDespesa,
} from "@/modules/caixa/despesas";
import { abrirTurno, fecharTurno } from "@/modules/caixa/service";
import { limparBanco } from "@testes/apoio/db";
import { atorCom } from "@testes/apoio/fabricas";

const fin = atorCom("despesas.gerenciar", "caixa.ver", "caixa.operar");
const hoje = hojeBrasil();

beforeEach(limparBanco);

describe("despesas", () => {
  it("paga em dinheiro do caixa sai do turno e não paga duas vezes", async () => {
    const { id: categoriaId } = await salvarCategoriaDespesa(fin, { nome: "Energia" });
    const d = await criarDespesa(fin, { categoriaId, descricao: "Luz", valor: 20000, data: hoje, situacao: "a_pagar" });
    await expect(pagarDespesa(fin, { id: d.id, forma: "dinheiro", doCaixa: true })).rejects.toMatchObject({
      codigo: "CAIXA_FECHADO",
    });
    const t = await abrirTurno(fin, { valorInicial: 50000 });
    await pagarDespesa(fin, { id: d.id, forma: "dinheiro", doCaixa: true });
    await expect(pagarDespesa(fin, { id: d.id, forma: "pix", doCaixa: false })).rejects.toMatchObject({
      codigo: "DESPESA_JA_PAGA",
    });
    expect((await fecharTurno(fin, { turnoId: t.id, valorContado: 30000 })).esperado).toBe(30000);
  });

  it("criada já paga em PIX não mexe no caixa", async () => {
    const { id: categoriaId } = await salvarCategoriaDespesa(fin, { nome: "Internet" });
    await criarDespesa(fin, { categoriaId, descricao: "Plano", valor: 10000, data: hoje, situacao: "paga", forma: "pix" });
    const lista = await listarDespesas(fin, { pagina: 1 });
    expect(lista.itens).toEqual([expect.objectContaining({ descricao: "Plano", situacao: "paga", forma: "pix", categoria: "Internet" })]);
  });

  it("recusa paga sem forma, caixa com forma que não é dinheiro e categoria repetida", async () => {
    const { id: categoriaId } = await salvarCategoriaDespesa(fin, { nome: "Limpeza" });
    await expect(
      criarDespesa(fin, { categoriaId, descricao: "X", valor: 100, data: hoje, situacao: "paga" }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(
      criarDespesa(fin, { categoriaId, descricao: "X", valor: 100, data: hoje, situacao: "paga", forma: "pix", doCaixa: true }),
    ).rejects.toBeInstanceOf(ErroValidacao);
    await expect(salvarCategoriaDespesa(fin, { nome: "Limpeza" })).rejects.toMatchObject({
      codigo: "CATEGORIA_DUPLICADA",
    });
    expect((await listarCategoriasDespesa(fin)).map((c) => c.nome)).toEqual(["Limpeza"]);
  });

  it("exige permissão", async () => {
    await expect(salvarCategoriaDespesa(atorCom(), { nome: "X" })).rejects.toBeInstanceOf(ErroPermissao);
    await expect(listarDespesas(atorCom(), { pagina: 1 })).rejects.toBeInstanceOf(ErroPermissao);
  });
});
