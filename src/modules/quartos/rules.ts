// O que é: regra pura que decide o status mostrado de cada quarto.
// Onde é usado: painel de quartos, a partir da fase 3.

export type StatusQuarto = "ocupado" | "manutencao" | "limpeza" | "reservado" | "disponivel";

// Escolhe o status pela prioridade: ocupado, manutenção, limpeza, reservado, disponível.
export function statusDoQuarto(e: {
  hospedagemAtiva: boolean;
  bloqueioHoje: boolean;
  situacao: "livre" | "limpeza";
  chegadaHoje: boolean;
}): StatusQuarto {
  if (e.hospedagemAtiva) return "ocupado";
  if (e.bloqueioHoje) return "manutencao";
  if (e.situacao === "limpeza") return "limpeza";
  if (e.chegadaHoje) return "reservado";
  return "disponivel";
}
