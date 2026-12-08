// O que é: as coleções do caixa e das despesas (arquivos dados/<nome>.json).
// Onde é usado: caixa/service.ts, caixa/despesas.ts e cobranca.

import { colecao } from "@/lib/db/colecao";

export const caixaTurnos = colecao<{
  id: string;
  abertoPor: string;
  abertoEm: Date;
  valorInicial: number;
  fechadoPor: string | null;
  fechadoEm: Date | null;
  valorEsperado: number | null;
  valorContado: number | null;
  diferenca: number | null;
}>("caixa_turnos", {
  datas: ["abertoEm", "fechadoEm"],
  padroes: () => ({
    abertoEm: new Date(),
    fechadoPor: null,
    fechadoEm: null,
    valorEsperado: null,
    valorContado: null,
    diferenca: null,
  }),
  // Só um turno de caixa aberto por vez no hotel.
  unicos: [{ nome: "caixa_um_turno_aberto", campos: [], quando: (t) => t.fechadoEm === null }],
});

export const caixaMovimentos = colecao<{
  id: string;
  turnoId: string;
  tipo: "pagamento" | "estorno" | "despesa" | "sangria" | "reforco";
  valor: number;
  motivo: string | null;
  autorId: string;
  criadoEm: Date;
}>("caixa_movimentos", {
  datas: ["criadoEm"],
  padroes: () => ({ motivo: null, criadoEm: new Date() }),
});

export const despesaCategorias = colecao<{ id: string; nome: string }>("despesa_categorias", {
  unicos: [{ nome: "despesa_categorias_nome_unique", campos: ["nome"] }],
});

export const despesas = colecao<{
  id: string;
  categoriaId: string;
  descricao: string;
  valor: number;
  data: string;
  situacao: "a_pagar" | "paga";
  forma: string | null;
  doCaixa: boolean;
  turnoId: string | null;
  pagaEm: Date | null;
  autorId: string;
  criadoEm: Date;
}>("despesas", {
  datas: ["pagaEm", "criadoEm"],
  padroes: () => ({ forma: null, doCaixa: false, turnoId: null, pagaEm: null, criadoEm: new Date() }),
});
