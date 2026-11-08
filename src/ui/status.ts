// O que é: nomes e cores dos status de quarto e das situações de reserva.
// Onde é usado: mapa de reservas, painel de quartos e páginas de reserva.

import type { StatusQuarto } from "@/modules/quartos/rules";
import type { SituacaoReserva } from "@/modules/reservas/rules";

export { NOMES_SITUACAO } from "@/modules/reservas/rules";

// Nome de cada status de quarto na tela.
export const NOMES_STATUS: Record<StatusQuarto, string> = {
  ocupado: "Ocupado",
  manutencao: "Em manutenção",
  limpeza: "Em limpeza",
  reservado: "Chegada prevista",
  disponivel: "Disponível",
};

// Etiqueta de cada status: fundo claro e texto na cor do status. O nome sempre acompanha a cor.
export const COR_STATUS: Record<StatusQuarto, string> = {
  ocupado: "bg-ocupado/12 text-ocupado",
  manutencao: "bg-manutencao/12 text-manutencao",
  limpeza: "bg-limpeza/15 text-[#7a5a17]",
  reservado: "bg-reservado/12 text-reservado",
  disponivel: "bg-disponivel/12 text-disponivel",
};

// Fundo dos blocos de reserva no mapa, conforme a situação.
export const COR_SITUACAO: Record<SituacaoReserva, string> = {
  pendente: "bg-reservado/15 text-tinta border border-dashed border-reservado",
  confirmada: "bg-reservado text-white",
  em_hospedagem: "bg-ocupado text-white",
  concluida: "bg-linha text-tinta-suave",
  cancelada: "bg-linha text-tinta-suave line-through",
  nao_compareceu: "bg-linha text-tinta-suave line-through",
};
