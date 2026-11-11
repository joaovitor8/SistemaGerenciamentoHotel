// O que é: testes da leitura de campos de formulário nas ações.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { caminhoInterno, lerNumero, lerPagina, lerTexto, lerValor } from "@/lib/campos";

function dados(campos: Record<string, string>) {
  const d = new FormData();
  for (const [k, v] of Object.entries(campos)) d.set(k, v);
  return d;
}

describe("campos do formulário", () => {
  it("lê texto, com vazio quando o campo não existe", () => {
    expect(lerTexto(dados({ nome: "Ana" }), "nome")).toBe("Ana");
    expect(lerTexto(dados({}), "nome")).toBe("");
  });

  it("lê número, com NaN quando vazio para a validação apontar o campo", () => {
    expect(lerNumero(dados({ n: "3" }), "n")).toBe(3);
    expect(lerNumero(dados({ n: "" }), "n")).toBeNaN();
  });

  it("lê valor em reais como centavos e indica o campo no erro", () => {
    expect(lerValor(dados({ v: "R$ 350,00" }), "v")).toBe(35000);
    expect(lerValor(dados({ v: "" }), "v")).toBeNull();
    expect(() => lerValor(dados({ v: "abc" }), "v")).toThrow(
      expect.objectContaining({ campos: { v: "Valor inválido" } }),
    );
  });
});

describe("lerPagina", () => {
  it("aceita só números inteiros a partir de 1", () => {
    expect(lerPagina("3")).toBe(3);
    for (const texto of [undefined, "", "0", "-2", "1.7", "1e999", "abc"]) expect(lerPagina(texto)).toBe(1);
  });
});

describe("caminhoInterno", () => {
  it("aceita só caminhos deste site e troca o resto pelo início", () => {
    expect(caminhoInterno("/q/abc")).toBe("/q/abc");
    expect(caminhoInterno("//exemplo.com")).toBe("/");
    expect(caminhoInterno(String.raw`/\exemplo.com`)).toBe("/");
    expect(caminhoInterno("https://exemplo.com")).toBe("/");
    expect(caminhoInterno("")).toBe("/");
    expect(caminhoInterno(undefined)).toBe("/");
    // O navegador apaga tab e quebra de linha: "/\t/x.com" viraria "//x.com", outro site.
    expect(caminhoInterno("/\t/exemplo.com")).toBe("/");
    expect(caminhoInterno("/\n/exemplo.com")).toBe("/");
  });
});
