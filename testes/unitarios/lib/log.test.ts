// O que é: testes da limpeza de dados no log.
// Onde é usado: "npm run test:unit".

import { afterEach, describe, expect, it, vi } from "vitest";
import { instalarFiltroDeLog, registrarErro, semParametros } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

describe("semParametros", () => {
  it("corta parâmetros de várias linhas até o início da pilha", () => {
    const texto =
      'Failed query: update "hotel"\nparams: regra 1\nregra 2\nsenha-wifi,52998224725\n    at arquivo.ts:1:1';
    const limpo = semParametros(texto);
    expect(limpo).not.toContain("senha-wifi");
    expect(limpo).not.toContain("regra 2");
    expect(limpo).toContain("arquivo.ts");
    expect(limpo).toContain("Failed query");
  });

  it("corta até o fim quando não há pilha", () => {
    expect(semParametros('Failed query: x\nparams: a\nb')).toBe("Failed query: x\nparams: [omitidos]");
  });
});

describe("registrarErro", () => {
  it("não grava os parâmetros de consultas que falharam", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const erro = new Error('Failed query: insert into "hospedes"\nparams: João,52998224725');
    erro.stack = `Error: ${erro.message}\n    at arquivo.ts:1:1`;
    registrarErro("ABC", erro);
    const saida = log.mock.calls[0][0] as string;
    expect(saida).not.toContain("52998224725");
    expect(saida).toContain("arquivo.ts");
    expect(JSON.parse(saida)).toMatchObject({ ocorrencia: "ABC", nome: "Error" });
  });

  it("grava o código do PostgreSQL da causa", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registrarErro("ABC", new Error("Failed query", { cause: { code: "23505" } }));
    expect(JSON.parse(log.mock.calls[0][0] as string)).toMatchObject({ codigo: "23505" });
  });
});

describe("instalarFiltroDeLog", () => {
  it("limpa erros e textos que o Next envia ao console", () => {
    const original = vi.fn();
    const consoleFalso = { error: original };
    instalarFiltroDeLog(consoleFalso);
    consoleFalso.error(new Error("Failed query: x\nparams: 52998224725"));
    consoleFalso.error("Failed query: x\nparams: 52998224725", 7);
    const saida = JSON.stringify(original.mock.calls);
    expect(saida).not.toContain("52998224725");
    expect(original.mock.calls[1][1]).toBe(7);
  });
});
