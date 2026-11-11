// O que é: testes do cálculo da conta.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { calcularConta } from "@/modules/cobranca/rules";

it("soma noites e extras, desconta descontos e pagamentos líquidos", () => {
  expect(
    calcularConta({
      noites: [{ valor: 30000 }, { valor: 30000 }],
      lancamentos: [
        { tipo: "extra", valor: 5000 },
        { tipo: "desconto", valor: 1000 },
      ],
      pagamentos: [{ valor: 20000 }, { valor: -5000 }],
    }),
  ).toEqual({ noites: 60000, extras: 5000, descontos: 1000, total: 64000, pago: 15000, saldo: 49000 });
});

it("saldo negativo indica valor a devolver", () => {
  expect(calcularConta({ noites: [{ valor: 100 }], lancamentos: [], pagamentos: [{ valor: 300 }] }).saldo).toBe(-200);
});
