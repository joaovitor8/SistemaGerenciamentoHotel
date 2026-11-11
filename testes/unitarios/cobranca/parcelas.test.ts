// O que é: testes da divisão do crédito em parcelas.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { gerarParcelas } from "@/modules/cobranca/rules";

it("divide com os centavos na primeira e aplica a taxa a cada 30 dias", () => {
  expect(gerarParcelas({ valor: 10000, quantidade: 3, taxaBp: 299, dataPagamento: "2026-11-04" })).toEqual([
    { numero: 1, bruto: 3334, liquido: 3234, prevista: "2026-12-04" },
    { numero: 2, bruto: 3333, liquido: 3233, prevista: "2027-01-03" },
    { numero: 3, bruto: 3333, liquido: 3233, prevista: "2027-02-02" },
  ]);
});

it("sem taxa, o líquido é igual ao bruto", () => {
  expect(gerarParcelas({ valor: 10000, quantidade: 1, dataPagamento: "2026-11-04" })[0]).toEqual({
    numero: 1,
    bruto: 10000,
    liquido: 10000,
    prevista: "2026-12-04",
  });
});

it("a soma das parcelas é sempre o valor pago", () => {
  for (const [valor, quantidade] of [[100, 3], [1, 2], [99999, 12], [5, 5]]) {
    const soma = gerarParcelas({ valor, quantidade, dataPagamento: "2026-11-04" }).reduce((s, p) => s + p.bruto, 0);
    expect(soma).toBe(valor);
  }
});
