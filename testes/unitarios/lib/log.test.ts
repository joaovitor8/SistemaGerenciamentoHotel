// O que é: testes do registro de erros no log.
// Onde é usado: "npm run test:unit".

import { afterEach, describe, expect, it, vi } from "vitest";
import { registrarErro } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

describe("registrarErro", () => {
  it("grava a ocorrência, o nome e a pilha em JSON", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const erro = new Error("falhou");
    erro.stack = `Error: falhou\n    at arquivo.ts:1:1`;
    registrarErro("ABC", erro);
    const saida = log.mock.calls[0][0] as string;
    expect(saida).toContain("arquivo.ts");
    expect(JSON.parse(saida)).toMatchObject({ ocorrencia: "ABC", nome: "Error", mensagem: "falhou" });
  });

  it("grava o código da causa", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registrarErro("ABC", new Error("Sem acesso à pasta", { cause: { code: "EACCES" } }));
    expect(JSON.parse(log.mock.calls[0][0] as string)).toMatchObject({ codigo: "EACCES" });
  });
});
