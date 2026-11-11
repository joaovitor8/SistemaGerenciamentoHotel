// O que é: testes da conversão de valores.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { formatarBRL, parseBRL } from "@/lib/dinheiro";
import { ErroValidacao } from "@/lib/erros";

describe("parseBRL", () => {
  it.each([
    ["R$ 1.234,56", 123456],
    ["10", 1000],
    ["0,07", 7],
    ["1234.56", 123456],
    ["1.234", 123400],
    ["  350,00 ", 35000],
    ["-5,00", -500],
  ])("%s vira %i centavos", (texto, centavos) => {
    expect(parseBRL(texto)).toBe(centavos);
  });

  it.each(["abc", "", "1,234,56", "10,5,5", "1,234"])("recusa %j", (texto) => {
    expect(() => parseBRL(texto)).toThrow(ErroValidacao);
  });
});

describe("formatarBRL", () => {
  it("formata centavos em reais", () => {
    expect(formatarBRL(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatarBRL(0).replace(/\s/g, " ")).toBe("R$ 0,00");
  });
});

describe("parseBRL com nome do campo", () => {
  it("indica o campo no erro de validação", () => {
    expect(() => parseBRL("abc", "valorBase")).toThrow(
      expect.objectContaining({ campos: { valorBase: "Valor inválido" } }),
    );
  });
});
