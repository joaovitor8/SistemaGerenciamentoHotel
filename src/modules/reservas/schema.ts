// O que é: as coleções de alocações, reservas e noites (arquivos dados/<nome>.json).
// Onde é usado: reservas/*, hospedagens, cobranca, relatorios e lgpd.

import { colecao } from "@/lib/db/colecao";

export const alocacoes = colecao<{
  id: string;
  quartoId: string;
  entrada: string;
  saida: string;
  tipo: "reserva" | "bloqueio";
  motivo: string | null;
  ativa: boolean;
  criadoEm: Date;
}>("alocacoes", {
  datas: ["criadoEm"],
  padroes: () => ({ motivo: null, ativa: true, criadoEm: new Date() }),
});

export const reservas = colecao<{
  id: string;
  titularId: string;
  quartoId: string;
  alocacaoId: string;
  entrada: string;
  saida: string;
  numeroHospedes: number;
  situacao: "pendente" | "confirmada" | "em_hospedagem" | "concluida" | "cancelada" | "nao_compareceu";
  observacoes: string | null;
  motivoEncerramento: string | null;
  criadaEm: Date;
  encerradaEm: Date | null;
}>("reservas", {
  datas: ["criadaEm", "encerradaEm"],
  padroes: () => ({ observacoes: null, motivoEncerramento: null, criadaEm: new Date(), encerradaEm: null }),
  unicos: [{ nome: "reservas_alocacao_id_unique", campos: ["alocacaoId"] }],
});

export const reservaNoites = colecao<{ reservaId: string; data: string; valor: number }>("reserva_noites", {
  chave: ["reservaId", "data"],
});
