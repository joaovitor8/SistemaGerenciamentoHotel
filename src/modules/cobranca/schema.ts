// O que é: as coleções da conta, pagamentos, parcelas e comprovantes (arquivos dados/<nome>.json).
// Onde é usado: cobranca/*, caixa, relatorios e lgpd.

import { colecao } from "@/lib/db/colecao";

export const contaLancamentos = colecao<{
  id: string;
  reservaId: string;
  tipo: "extra" | "desconto";
  descricao: string;
  valor: number;
  autorId: string;
  criadoEm: Date;
}>("conta_lancamentos", { datas: ["criadoEm"], padroes: () => ({ criadoEm: new Date() }) });

export const pagamentos = colecao<{
  id: string;
  reservaId: string;
  forma: "dinheiro" | "pix" | "cartao_debito" | "cartao_credito";
  valor: number;
  autorizacao: string | null;
  parcelas: number | null;
  taxaBp: number | null;
  turnoId: string | null;
  estornoDeId: string | null;
  motivo: string | null;
  chaveIdempotencia: string;
  autorId: string;
  criadoEm: Date;
}>("pagamentos", {
  datas: ["criadoEm"],
  padroes: () => ({
    autorizacao: null,
    parcelas: null,
    taxaBp: null,
    turnoId: null,
    estornoDeId: null,
    motivo: null,
    criadoEm: new Date(),
  }),
  unicos: [{ nome: "pagamentos_chave_unica", campos: ["reservaId", "chaveIdempotencia"] }],
});

export const parcelas = colecao<{
  id: string;
  pagamentoId: string;
  numero: number;
  bruto: number;
  liquido: number;
  prevista: string;
  situacao: "pendente" | "recebida" | "cancelada";
  recebidaEm: string | null;
}>("parcelas", { padroes: () => ({ situacao: "pendente", recebidaEm: null }) });

export const contadores = colecao<{ nome: string; valor: number }>("contadores", { chave: ["nome"] });

export const comprovantes = colecao<{
  id: string;
  numero: number;
  tipo: "pagamento" | "extrato_fechamento";
  reservaId: string;
  pagamentoId: string | null;
  dados: unknown;
  emitidoPor: string;
  emitidoEm: Date;
  impressoes: number;
}>("comprovantes", {
  datas: ["emitidoEm"],
  padroes: () => ({ pagamentoId: null, emitidoEm: new Date(), impressoes: 0 }),
  unicos: [{ nome: "comprovantes_numero_unique", campos: ["numero"] }],
});
