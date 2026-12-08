// O que é: testes da camada de coleções gravadas em arquivos JSON.
// Onde é usado: "npm run test:unit".

import { mkdtemp, readFile, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Armazem } from "@/lib/db/armazem";
import { colecao, ErroUnico } from "@/lib/db/colecao";

type Item = { id: string; nome: string; codigo: string | null; nota: string | null; valor: number; criadoEm: Date };

const itens = colecao<Item>("itens", {
  datas: ["criadoEm"],
  padroes: () => ({ criadoEm: new Date(), nota: null, codigo: null, valor: 0 }),
  unicos: [{ nome: "itens_codigo", campos: ["codigo"] }],
});
const outros = colecao<{ id: string; x: number }>("outros");

const pastaNova = () => mkdtemp(path.join(tmpdir(), "armazem-"));
const existe = (f: string) => access(f).then(() => true, () => false);

describe("Armazem", () => {
  it("inserir gera id e aplica padrões", async () => {
    const a = new Armazem(await pastaNova());
    const d = await a.colecao(itens).inserir({ nome: "A" });
    expect(d.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(d.nota).toBeNull();
    expect(d.criadoEm).toBeInstanceOf(Date);
  });

  it("grava em <pasta>/itens.json indentado", async () => {
    const pasta = await pastaNova();
    await new Armazem(pasta).colecao(itens).inserir({ nome: "A" });
    const texto = await readFile(path.join(pasta, "itens.json"), "utf8");
    expect(JSON.parse(texto)).toHaveLength(1);
    expect(texto).toContain("\n  {");
  });

  it("datas voltam como Date depois de reabrir", async () => {
    const pasta = await pastaNova();
    const d = await new Armazem(pasta).colecao(itens).inserir({ nome: "A" });
    const lido = await new Armazem(pasta).colecao(itens).buscar(d.id);
    expect(lido!.criadoEm).toBeInstanceOf(Date);
    expect(lido!.criadoEm.getTime()).toBe(d.criadoEm.getTime());
  });

  it("transação é tudo-ou-nada", async () => {
    const pasta = await pastaNova();
    const a = new Armazem(pasta);
    await expect(
      a.transacao(async (tx) => {
        await tx.colecao(itens).inserir({ nome: "A" });
        await tx.colecao(itens).inserir({ nome: "B" });
        throw new Error("x");
      }),
    ).rejects.toThrow("x");
    expect(await a.colecao(itens).listar()).toEqual([]);
    expect(await existe(path.join(pasta, "itens.json"))).toBe(false);
  });

  it("transação interna desfaz só a si mesma", async () => {
    const a = new Armazem(await pastaNova());
    await a.transacao(async (tx) => {
      await tx.colecao(itens).inserir({ nome: "A" });
      await tx
        .transacao(async (t) => {
          await t.colecao(itens).inserir({ nome: "B" });
          throw new Error("interna");
        })
        .catch(() => {});
      await tx.colecao(itens).inserir({ nome: "C" });
    });
    const nomes = (await a.colecao(itens).listar()).map((d) => d.nome).sort();
    expect(nomes).toEqual(["A", "C"]);
  });

  it("db.transacao dentro de transação não trava", { timeout: 2000 }, async () => {
    const a = new Armazem(await pastaNova());
    await a.transacao(async () => {
      await a.transacao(async (t) => t.colecao(itens).inserir({ nome: "dentro" }));
    });
    expect((await a.colecao(itens).listar()).map((d) => d.nome)).toEqual(["dentro"]);
  });

  it("unicidade", async () => {
    const a = new Armazem(await pastaNova());
    const c = a.colecao(itens);
    await c.inserir({ nome: "A", codigo: "X" });
    await expect(c.inserir({ nome: "B", codigo: "X" })).rejects.toMatchObject({ restricao: "itens_codigo" });
    await expect(c.inserir({ nome: "B", codigo: "X" })).rejects.toBeInstanceOf(ErroUnico);
    await c.inserir({ nome: "N1", codigo: null });
    await c.inserir({ nome: "N2", codigo: null });
    const y = await c.inserir({ nome: "C", codigo: "Y" });
    await expect(c.atualizar(y.id, { codigo: "X" })).rejects.toBeInstanceOf(ErroUnico);
  });

  it("restrição sem campos só com quando", async () => {
    type T = { id: string; fechado: string | null };
    const turnos = colecao<T>("turnos", {
      padroes: () => ({ fechado: null }),
      unicos: [{ nome: "um_aberto", campos: [], quando: (d) => d.fechado === null }],
    });
    const c = new Armazem(await pastaNova()).colecao(turnos);
    await c.inserir({ fechado: "2026-01-01" });
    await c.inserir({ fechado: "2026-01-02" });
    await c.inserir({});
    await expect(c.inserir({})).rejects.toMatchObject({ restricao: "um_aberto" });
  });

  it("escrita fora de transação é imediata", async () => {
    const pasta = await pastaNova();
    await new Armazem(pasta).colecao(itens).inserir({ nome: "A" });
    expect(await existe(path.join(pasta, "itens.json"))).toBe(true);
  });

  it("alterar o objeto devolvido não altera o dado", async () => {
    const c = new Armazem(await pastaNova()).colecao(itens);
    const { id } = await c.inserir({ nome: "original" });
    const d = await c.buscar(id);
    d!.nome = "mudou";
    (await c.listar())[0].nome = "mudou";
    expect((await c.buscar(id))!.nome).toBe("original");
  });

  it("ignora .tmp abandonado", async () => {
    const pasta = await pastaNova();
    await new Armazem(pasta).colecao(itens).inserir({ nome: "A" });
    await writeFile(path.join(pasta, "itens.json.tmp"), "{lixo");
    const lista = await new Armazem(pasta).colecao(itens).listar();
    expect(lista.map((d) => d.nome)).toEqual(["A"]);
  });

  it("vê gravação de outro processo", async () => {
    const pasta = await pastaNova();
    const a = new Armazem(pasta);
    const b = new Armazem(pasta);
    expect(await a.colecao(itens).listar()).toEqual([]);
    await b.colecao(itens).inserir({ nome: "de b" });
    expect((await a.colecao(itens).listar()).map((d) => d.nome)).toEqual(["de b"]);
  });

  it("duas instâncias concorrentes não perdem gravação", async () => {
    const pasta = await pastaNova();
    const a = new Armazem(pasta);
    const b = new Armazem(pasta);
    const { id } = await a.colecao(itens).inserir({ nome: "contador" });
    const incrementar = (arm: Armazem) =>
      arm.transacao(async (tx) => {
        const d = await tx.colecao(itens).buscar(id);
        await new Promise((r) => setTimeout(r, 1));
        await tx.colecao(itens).atualizar(id, { valor: d!.valor + 1 });
      });
    await Promise.all(Array.from({ length: 20 }, () => [incrementar(a), incrementar(b)]).flat());
    expect((await a.colecao(itens).buscar(id))!.valor).toBe(40);
  });

  it("esvaziar mantém as citadas", async () => {
    const pasta = await pastaNova();
    const a = new Armazem(pasta);
    await a.colecao(itens).inserir({ nome: "A" });
    await a.colecao(outros).inserir({ x: 1 });
    await new Armazem(pasta).esvaziar(["outros"]);
    expect(await a.colecao(itens).listar()).toEqual([]);
    expect(await a.colecao(outros).listar()).toHaveLength(1);
  });

  it("chave composta", async () => {
    const pares = colecao<{ a: string; b: string }>("pares", { chave: ["a", "b"] });
    const c = new Armazem(await pastaNova()).colecao(pares);
    const d = await c.inserir({ a: "1", b: "2" });
    expect(d).toEqual({ a: "1", b: "2" });
    expect(await c.buscar((p) => p.a === "1" && p.b === "2")).toEqual({ a: "1", b: "2" });
    await c.remover((p) => p.a === "1");
    expect(await c.listar()).toEqual([]);
  });

  it("verificar aceita pasta válida", async () => {
    await expect(new Armazem(await pastaNova()).verificar()).resolves.toBeUndefined();
  });
});
