// O que é: testes das funções de data.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { adicionarDias, ehDataValida, formatarData, formatarDataHora, hojeBrasil, noitesEntre } from "@/lib/datas";

describe("datas", () => {
  it("hoje usa o fuso de Brasília", () => {
    expect(hojeBrasil(new Date("2026-11-05T02:30:00Z"))).toBe("2026-11-04");
    expect(hojeBrasil(new Date("2026-11-05T03:30:00Z"))).toBe("2026-11-05");
  });

  it("lista as noites sem incluir o dia da saída", () => {
    expect(noitesEntre("2026-11-10", "2026-11-12")).toEqual(["2026-11-10", "2026-11-11"]);
    expect(noitesEntre("2026-11-10", "2026-11-10")).toEqual([]);
  });

  it("soma dias atravessando o ano", () => {
    expect(adicionarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(adicionarDias("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("formata para dd/mm/aaaa", () => {
    expect(formatarData("2026-11-04")).toBe("04/11/2026");
  });
});

describe("formatarDataHora", () => {
  it("mostra o horário de Brasília", () => {
    expect(formatarDataHora(new Date("2026-11-05T02:30:00Z"))).toBe("04/11/2026, 23:30");
  });
});

describe("ehDataValida", () => {
  it("aceita datas que existem no calendário", () => {
    expect(ehDataValida("2028-02-29")).toBe(true);
    expect(ehDataValida("2027-02-29")).toBe(false);
    expect(ehDataValida("2027-02-30")).toBe(false);
    expect(ehDataValida("2027-13-01")).toBe(false);
    expect(ehDataValida("01/02/2027")).toBe(false);
  });
});
