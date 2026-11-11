// O que é: testes do conteúdo impresso no comprovante.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { formatarBRL } from "@/lib/dinheiro";
import { montarConteudo, type DadosComprovante } from "@/modules/cobranca/conteudo-comprovante";

const dados: DadosComprovante = {
  numero: 7,
  tipo: "extrato_fechamento",
  emitidoEm: "2026-11-10T15:00:00.000Z",
  hotel: { nome: "Pousada Mar Azul", documento: "12.345.678/0001-90", endereco: "Rua A, 1", telefone: "(13) 3333-0000" },
  hospede: { nome: "Ana Lima", documento: "***.982.247-**" },
  reserva: { quarto: "12", entrada: "2026-11-08", saida: "2026-11-10" },
  noites: [
    { data: "2026-11-08", valor: 30000 },
    { data: "2026-11-09", valor: 30000 },
  ],
  lancamentos: [{ tipo: "extra", descricao: "Frigobar", valor: 1500 }],
  pagamentos: [{ forma: "pix", valor: 61500, data: "2026-11-10T14:00:00.000Z", parcelas: null }],
  resumo: { noites: 60000, extras: 1500, descontos: 0, total: 61500, pago: 61500, saldo: 0 },
  linkHospede: "https://exemplo.test/r/abc",
};

it("traz o aviso fiscal, os itens e os totais", () => {
  const c = montarConteudo(dados, false);
  expect(c.aviso).toBe("Documento sem valor fiscal");
  expect(c.titulo).toBe("Extrato da conta nº 7");
  expect(c.itens).toContainEqual({ descricao: "Diária 08/11/2026", valor: formatarBRL(30000) });
  expect(c.itens).toContainEqual({ descricao: "Frigobar", valor: formatarBRL(1500) });
  expect(c.pagamentos).toContainEqual({ descricao: "PIX em 10/11/2026", valor: formatarBRL(61500) });
  expect(c.linhasTotais).toContainEqual({ rotulo: "Saldo", valor: formatarBRL(0) });
});

it("marca a segunda via", () => {
  expect(montarConteudo(dados, true).titulo).toBe("Extrato da conta nº 7 (2ª via)");
});

it("comprovante de pagamento mostra o pagamento e o crédito parcelado", () => {
  const c = montarConteudo(
    {
      ...dados,
      tipo: "pagamento",
      pagamentos: [{ forma: "cartao_credito", valor: 61500, data: "2026-11-10T14:00:00.000Z", parcelas: 3 }],
    },
    false,
  );
  expect(c.titulo).toBe("Comprovante de pagamento nº 7");
  expect(c.pagamentos[0].descricao).toBe("Cartão de crédito em 3x em 10/11/2026");
});
