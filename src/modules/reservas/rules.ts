// O que é: regras puras do ciclo da reserva, sem acesso ao banco.
// Onde é usado: reservas/service.ts e hospedagens/service.ts.

export type SituacaoReserva =
  | "pendente"
  | "confirmada"
  | "em_hospedagem"
  | "concluida"
  | "cancelada"
  | "nao_compareceu";

// Para onde cada situação pode ir. Concluída, cancelada e não compareceu são finais.
const PROXIMAS: Record<SituacaoReserva, SituacaoReserva[]> = {
  pendente: ["confirmada", "em_hospedagem", "cancelada", "nao_compareceu"],
  confirmada: ["em_hospedagem", "cancelada", "nao_compareceu"],
  em_hospedagem: ["concluida"],
  concluida: [],
  cancelada: [],
  nao_compareceu: [],
};

// Diz se a reserva pode passar de uma situação para outra.
export function transicaoValida(de: SituacaoReserva, para: SituacaoReserva): boolean {
  return PROXIMAS[de].includes(para);
}

// Nome de cada situação na tela.
export const NOMES_SITUACAO: Record<SituacaoReserva, string> = {
  pendente: "Pendente",
  confirmada: "Confirmada",
  em_hospedagem: "Em hospedagem",
  concluida: "Concluída",
  cancelada: "Cancelada",
  nao_compareceu: "Não compareceu",
};
