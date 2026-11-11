// O que é: testes das regras de documento de hóspedes.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { formatarCPF, mascararDocumento, normalizarCPF, validarCPF } from "@/modules/hospedes/rules";

describe("validarCPF", () => {
  it("aceita CPF válido com ou sem pontuação", () => {
    expect(validarCPF("529.982.247-25")).toBe(true);
    expect(validarCPF("52998224725")).toBe(true);
  });

  it("recusa dígitos repetidos, dígito errado e tamanho errado", () => {
    expect(validarCPF("111.111.111-11")).toBe(false);
    expect(validarCPF("529.982.247-24")).toBe(false);
    expect(validarCPF("5299822472")).toBe(false);
    expect(validarCPF("")).toBe(false);
  });
});

describe("normalizarCPF", () => {
  it("deixa só os números", () => {
    expect(normalizarCPF(" 529.982.247-25 ")).toBe("52998224725");
  });
});

describe("mascararDocumento", () => {
  it("esconde o começo e o fim do CPF", () => {
    expect(mascararDocumento("52998224725")).toBe("***.982.247-**");
  });

  it("mostra só os 4 últimos caracteres de outros documentos", () => {
    expect(mascararDocumento("AB123456")).toBe("****3456");
    expect(mascararDocumento("AB1")).toBe("***");
  });
});

describe("formatarCPF", () => {
  it("põe a pontuação no CPF e deixa outros textos como estão", () => {
    expect(formatarCPF("52998224725")).toBe("529.982.247-25");
    expect(formatarCPF("AB123456")).toBe("AB123456");
  });
});
