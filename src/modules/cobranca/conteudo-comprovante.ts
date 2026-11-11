// O que é: monta o texto do comprovante a partir dos dados gravados na emissão. Sem banco e sem PDF.
// Onde é usado: cobranca/comprovantes.ts (para gerar o PDF).

import { formatarData, hojeBrasil, type DataISO } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import type { ResumoConta } from "./rules";

// Tudo que o comprovante mostra, guardado na emissão para a segunda via sair igual.
export type DadosComprovante = {
  numero: number;
  tipo: "pagamento" | "extrato_fechamento";
  emitidoEm: string;
  hotel: { nome: string; documento: string; endereco: string; telefone: string };
  hospede: { nome: string; documento: string | null };
  reserva: { quarto: string; entrada: DataISO; saida: DataISO };
  noites: { data: DataISO; valor: number }[];
  lancamentos: { tipo: "extra" | "desconto"; descricao: string; valor: number }[];
  pagamentos: { forma: string; valor: number; data: string; parcelas: number | null }[];
  resumo: ResumoConta;
  linkHospede: string;
};

export type ConteudoComprovante = {
  titulo: string;
  emitidoEm: string;
  hotel: string[];
  hospede: string[];
  itens: { descricao: string; valor: string }[];
  pagamentos: { descricao: string; valor: string }[];
  linhasTotais: { rotulo: string; valor: string }[];
  aviso: string;
  linkHospede: string;
};

export const NOMES_FORMA: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  cartao_debito: "Cartão de débito",
  cartao_credito: "Cartão de crédito",
};

// Nome do pagamento na tela e no comprovante, como "PIX", "Cartão de crédito em 3x" ou "Estorno de pix".
export function descreverPagamento(p: { forma: string; valor: number; parcelas: number | null }): string {
  const forma = NOMES_FORMA[p.forma] ?? p.forma;
  if (p.valor < 0) return `Estorno de ${forma.toLowerCase()}`;
  return p.parcelas && p.parcelas > 1 ? `${forma} em ${p.parcelas}x` : forma;
}

// Data de um instante no fuso de Brasília, em dd/mm/aaaa.
function dataDe(iso: string): string {
  return formatarData(hojeBrasil(new Date(iso)));
}

// Converte os dados gravados no texto de cada linha do comprovante.
export function montarConteudo(d: DadosComprovante, segundaVia: boolean): ConteudoComprovante {
  const nome = d.tipo === "pagamento" ? "Comprovante de pagamento" : "Extrato da conta";
  return {
    titulo: `${nome} nº ${d.numero}${segundaVia ? " (2ª via)" : ""}`,
    emitidoEm: `Emitido em ${dataDe(d.emitidoEm)}`,
    hotel: [d.hotel.nome, d.hotel.documento, d.hotel.endereco, d.hotel.telefone].filter(Boolean),
    hospede: [
      `Hóspede: ${d.hospede.nome}`,
      ...(d.hospede.documento ? [`Documento: ${d.hospede.documento}`] : []),
      `Quarto ${d.reserva.quarto}, de ${formatarData(d.reserva.entrada)} a ${formatarData(d.reserva.saida)}`,
    ],
    itens: [
      ...d.noites.map((n) => ({ descricao: `Diária ${formatarData(n.data)}`, valor: formatarBRL(n.valor) })),
      ...d.lancamentos.map((l) => ({
        descricao: l.tipo === "desconto" ? `Desconto: ${l.descricao}` : l.descricao,
        valor: formatarBRL(l.tipo === "desconto" ? -l.valor : l.valor),
      })),
    ],
    pagamentos: d.pagamentos.map((p) => ({
      descricao: `${descreverPagamento(p)} em ${dataDe(p.data)}`,
      valor: formatarBRL(p.valor),
    })),
    linhasTotais: [
      { rotulo: "Total", valor: formatarBRL(d.resumo.total) },
      { rotulo: "Pago", valor: formatarBRL(d.resumo.pago) },
      { rotulo: "Saldo", valor: formatarBRL(d.resumo.saldo) },
    ],
    aviso: "Documento sem valor fiscal",
    linkHospede: d.linkHospede,
  };
}
