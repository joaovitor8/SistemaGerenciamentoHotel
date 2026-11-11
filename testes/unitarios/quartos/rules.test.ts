// O que é: testes da regra de status dos quartos.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { statusDoQuarto } from "@/modules/quartos/rules";

const base = {
  hospedagemAtiva: false,
  bloqueioHoje: false,
  situacao: "livre" as const,
  chegadaHoje: false,
};

it("segue a prioridade da spec", () => {
  expect(
    statusDoQuarto({ ...base, hospedagemAtiva: true, bloqueioHoje: true, situacao: "limpeza" }),
  ).toBe("ocupado");
  expect(statusDoQuarto({ ...base, bloqueioHoje: true, situacao: "limpeza" })).toBe("manutencao");
  expect(statusDoQuarto({ ...base, situacao: "limpeza", chegadaHoje: true })).toBe("limpeza");
  expect(statusDoQuarto({ ...base, chegadaHoje: true })).toBe("reservado");
  expect(statusDoQuarto(base)).toBe("disponivel");
});
