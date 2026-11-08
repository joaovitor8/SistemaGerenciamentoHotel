// O que é: testes de executarAcao.
// Onde é usado: "npm run test:unit".

import { describe, expect, it, vi } from "vitest";
import { executarAcao } from "@/lib/acao";
import { ErroNaoEncontrado, ErroNegocio, ErroPermissao, ErroValidacao } from "@/lib/erros";

describe("executarAcao", () => {
  it("devolve os dados em caso de sucesso", async () => {
    expect(await executarAcao(async () => 1)).toEqual({ ok: true, dados: 1 });
  });

  it("traduz erro de negócio com link", async () => {
    const r = await executarAcao(async () => {
      throw new ErroNegocio("X", "msg", "/a");
    });
    expect(r).toMatchObject({ ok: false, tipo: "negocio", mensagem: "msg", link: "/a" });
  });

  it("traduz validação com os campos", async () => {
    const r = await executarAcao(async () => {
      throw new ErroValidacao({ nome: "Obrigatório" });
    });
    expect(r).toMatchObject({ ok: false, tipo: "validacao", campos: { nome: "Obrigatório" } });
  });

  it("traduz permissão e não encontrado", async () => {
    const p = await executarAcao(async () => {
      throw new ErroPermissao();
    });
    expect(p).toMatchObject({ ok: false, tipo: "permissao" });
    const n = await executarAcao(async () => {
      throw new ErroNaoEncontrado("Quarto");
    });
    expect(n).toMatchObject({ ok: false, tipo: "nao_encontrado" });
  });

  it("não vaza detalhe de erro inesperado", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await executarAcao(async () => {
      throw new Error("segredo");
    });
    expect(r).toMatchObject({ ok: false, tipo: "inesperado" });
    expect(r.ok === false && r.mensagem).not.toContain("segredo");
    expect(r.ok === false && r.ocorrencia).toMatch(/^[A-Z0-9]{8}$/);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("repassa redirecionamentos do Next", async () => {
    const redirecionamento = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/login;307;",
    });
    await expect(
      executarAcao(async () => {
        throw redirecionamento;
      }),
    ).rejects.toBe(redirecionamento);
  });
});
