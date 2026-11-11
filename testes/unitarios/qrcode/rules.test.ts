// O que é: testes da validade do link do hóspede.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { linkValido } from "@/modules/qrcode/rules";

const encerrada = new Date("2026-11-01T12:00:00Z");

it("vale enquanto a reserva está aberta e até 30 dias depois do encerramento", () => {
  expect(linkValido({ revogadoEm: null, encerradaEm: null }, new Date("2030-01-01"))).toBe(true);
  expect(linkValido({ revogadoEm: null, encerradaEm: encerrada }, new Date("2026-12-01T11:59:00Z"))).toBe(true);
  expect(linkValido({ revogadoEm: null, encerradaEm: encerrada }, new Date("2026-12-01T12:01:00Z"))).toBe(false);
});

it("link revogado não vale", () => {
  expect(linkValido({ revogadoEm: encerrada, encerradaEm: null }, new Date("2026-11-02"))).toBe(false);
});
