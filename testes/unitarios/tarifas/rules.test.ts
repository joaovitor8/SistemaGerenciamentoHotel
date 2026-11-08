// O que é: testes do cálculo do valor de cada noite.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { valorDaNoite } from "@/modules/tarifas/rules";

const temporadas = [{ inicio: "2026-12-20", fim: "2026-12-31", valor: 50000 }];

it("usa a temporada nos dias que ela cobre, inclusive o primeiro e o último", () => {
  expect(valorDaNoite("2026-12-19", 30000, temporadas)).toBe(30000);
  expect(valorDaNoite("2026-12-20", 30000, temporadas)).toBe(50000);
  expect(valorDaNoite("2026-12-31", 30000, temporadas)).toBe(50000);
  expect(valorDaNoite("2027-01-01", 30000, temporadas)).toBe(30000);
});

it("usa o valor base quando não há temporada", () => {
  expect(valorDaNoite("2026-12-20", 30000, [])).toBe(30000);
});
