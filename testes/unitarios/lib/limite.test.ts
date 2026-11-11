// O que é: testes do limite de requisições por chave.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { limitar } from "@/lib/limite";

it("deixa passar até o máximo na janela e libera quando a janela vira", () => {
  const chave = `ip-${Math.random()}`;
  expect(limitar(chave, 2, 1000, 0)).toBe(true);
  expect(limitar(chave, 2, 1000, 1)).toBe(true);
  expect(limitar(chave, 2, 1000, 2)).toBe(false);
  expect(limitar(chave, 2, 1000, 1001)).toBe(true);
});

it("chaves diferentes não se misturam", () => {
  const a = `a-${Math.random()}`;
  expect(limitar(a, 1, 1000, 0)).toBe(true);
  expect(limitar(a, 1, 1000, 1)).toBe(false);
  expect(limitar(`b-${Math.random()}`, 1, 1000, 1)).toBe(true);
});
