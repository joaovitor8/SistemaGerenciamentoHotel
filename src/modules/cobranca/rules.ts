// O que é: regras puras da conta e das parcelas, sem acesso ao banco.
// Onde é usado: cobranca/service.ts e cobranca/pagamentos.ts.

import { adicionarDias, type DataISO } from "@/lib/datas";

export type ResumoConta = {
  noites: number;
  extras: number;
  descontos: number;
  total: number;
  pago: number;
  saldo: number;
};

// Total = noites + extras − descontos. Saldo = total − pagamentos (estornos entram negativos).
export function calcularConta(e: {
  noites: { valor: number }[];
  lancamentos: { tipo: "extra" | "desconto"; valor: number }[];
  pagamentos: { valor: number }[];
}): ResumoConta {
  const soma = (lista: { valor: number }[]) => lista.reduce((s, x) => s + x.valor, 0);
  const noites = soma(e.noites);
  const extras = soma(e.lancamentos.filter((l) => l.tipo === "extra"));
  const descontos = soma(e.lancamentos.filter((l) => l.tipo === "desconto"));
  const total = noites + extras - descontos;
  const pago = soma(e.pagamentos);
  return { noites, extras, descontos, total, pago, saldo: total - pago };
}

// Divide o crédito em parcelas a cada 30 dias. A diferença de centavos fica na primeira.
// A taxa vem em pontos-base (2,99% = 299), e o líquido arredonda para o centavo mais próximo.
export function gerarParcelas(e: {
  valor: number;
  quantidade: number;
  taxaBp?: number;
  dataPagamento: DataISO;
}): { numero: number; bruto: number; liquido: number; prevista: DataISO }[] {
  const base = Math.floor(e.valor / e.quantidade);
  const resto = e.valor - base * e.quantidade;
  return Array.from({ length: e.quantidade }, (_, i) => {
    const bruto = base + (i === 0 ? resto : 0);
    return {
      numero: i + 1,
      bruto,
      liquido: bruto - Math.round((bruto * (e.taxaBp ?? 0)) / 10000),
      prevista: adicionarDias(e.dataPagamento, 30 * (i + 1)),
    };
  });
}
