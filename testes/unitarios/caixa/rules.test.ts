// O que é: testes do cálculo do saldo esperado do caixa.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { saldoEsperado } from "@/modules/caixa/rules";

it("soma o valor inicial e os movimentos com sinal", () => {
  expect(saldoEsperado(10000, [{ valor: 5000 }, { valor: -2000 }])).toBe(13000);
  expect(saldoEsperado(0, [])).toBe(0);
});
