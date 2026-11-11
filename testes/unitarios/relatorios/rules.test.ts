// O que é: testes das contas dos relatórios e do CSV.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { gerarCSV } from "@/modules/relatorios/csv";
import { diariaMedia, taxaOcupacao } from "@/modules/relatorios/rules";

describe("indicadores", () => {
  it("ocupação é noites vendidas sobre quartos × dias, e zero sem quartos", () => {
    expect(taxaOcupacao(15, 10, 3)).toBe(0.5);
    expect(taxaOcupacao(0, 0, 3)).toBe(0);
    expect(taxaOcupacao(3, 2, 0)).toBe(0);
  });

  it("diária média arredonda para o centavo e é zero sem noites", () => {
    expect(diariaMedia(60000, 2)).toBe(30000);
    expect(diariaMedia(10000, 3)).toBe(3333);
    expect(diariaMedia(0, 0)).toBe(0);
  });
});

describe("gerarCSV", () => {
  const linhas = [
    { n: 'João; "Jr"', v: "R$ 1,00" },
    { n: "=SOMA(A1)", v: "" },
    { n: "+1", v: "-R$ 5,00" },
    { n: "@x", v: "-10" },
    { n: "-2+3+cmd|' /C calc'!A0", v: "-1.234,56" },
  ];
  const csv = gerarCSV(
    [
      { titulo: "Nome", valor: (l: (typeof linhas)[number]) => l.n },
      { titulo: "Valor", valor: (l: (typeof linhas)[number]) => l.v },
    ],
    linhas,
  );

  it("abre no Excel em português: BOM, ponto e vírgula e quebra CRLF", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("Nome;Valor\r\n");
  });

  it("coloca entre aspas o que tem separador ou aspas", () => {
    expect(csv).toContain('"João; ""Jr""";R$ 1,00');
  });

  it("impede que a célula vire fórmula, sem estragar valores negativos", () => {
    expect(csv).toContain("'=SOMA(A1);");
    expect(csv).toContain("'+1;-R$ 5,00");
    expect(csv).toContain("'@x;-10");
    expect(csv).toContain("'-2+3+cmd|' /C calc'!A0;-1.234,56");
  });
});
