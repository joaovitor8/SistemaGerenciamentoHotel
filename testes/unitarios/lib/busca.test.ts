// O que é: testes de normalizarBusca.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { normalizarBusca } from "@/lib/busca";

it("tira acentos e maiúsculas", () => {
  expect(normalizarBusca("João ÁVILA")).toBe("joao avila");
});
