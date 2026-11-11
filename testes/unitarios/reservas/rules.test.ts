// O que é: testes do ciclo de situações da reserva.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { transicaoValida } from "@/modules/reservas/rules";

it("permite o caminho normal e a chegada sem confirmação", () => {
  expect(transicaoValida("pendente", "confirmada")).toBe(true);
  expect(transicaoValida("confirmada", "em_hospedagem")).toBe(true);
  expect(transicaoValida("pendente", "em_hospedagem")).toBe(true);
  expect(transicaoValida("em_hospedagem", "concluida")).toBe(true);
  expect(transicaoValida("pendente", "cancelada")).toBe(true);
  expect(transicaoValida("confirmada", "nao_compareceu")).toBe(true);
});

it("não deixa voltar nem cancelar quem já entrou ou saiu", () => {
  expect(transicaoValida("concluida", "cancelada")).toBe(false);
  expect(transicaoValida("em_hospedagem", "cancelada")).toBe(false);
  expect(transicaoValida("cancelada", "confirmada")).toBe(false);
  expect(transicaoValida("confirmada", "pendente")).toBe(false);
  expect(transicaoValida("nao_compareceu", "em_hospedagem")).toBe(false);
});
