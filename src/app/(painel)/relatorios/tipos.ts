// O que é: a lista de relatórios e como cada um vira tabela de texto (a mesma para a tela e o CSV).
// Onde é usado: relatorios/page.tsx, relatorios/[tipo]/page.tsx e relatorios/[tipo]/csv/route.ts.

import { formatarData, formatarDataHora, hojeBrasil } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import type { Ator } from "@/modules/acesso/service";
import type { Permissao } from "@/modules/acesso/permissoes";
import { NOMES_FORMA } from "@/modules/cobranca/conteudo-comprovante";
import { NOMES_SITUACAO, type SituacaoReserva } from "@/modules/reservas/rules";
import {
  relatorioMovimentacoes,
  relatorioOcupacao,
  relatorioParcelas,
  relatorioReservas,
  relatorioTurnos,
  type Periodo,
} from "@/modules/relatorios/service";

export type Filtro = Periodo & { situacao?: string };

// Uma tabela pronta para mostrar: cabeçalho, linhas e totais, tudo em texto já formatado.
export type Tabela = { cabecalho: string[]; linhas: string[][]; totais: [string, string][] };

type Relatorio = {
  titulo: string;
  descricao: string;
  permissao: Permissao;
  situacoes?: [string, string][];
  carregar: (ator: Ator, f: Filtro) => Promise<Tabela>;
};

const porcento = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const SITUACOES_PARCELA: [string, string][] = [
  ["pendente", "A receber"],
  ["recebida", "Recebida"],
  ["cancelada", "Cancelada"],
];
const nomeParcela = Object.fromEntries(SITUACOES_PARCELA);

// Só aceita a situação se for uma das da lista.
function situacaoValida<T extends string>(lista: [string, string][], s?: string): T | undefined {
  return lista.some(([v]) => v === s) ? (s as T) : undefined;
}

export const RELATORIOS: Record<string, Relatorio> = {
  reservas: {
    titulo: "Reservas",
    descricao: "Reservas com alguma noite no período.",
    permissao: "relatorios.operacionais",
    situacoes: Object.entries(NOMES_SITUACAO),
    async carregar(ator, f) {
      const linhas = await relatorioReservas(ator, {
        ...f,
        situacao: situacaoValida<SituacaoReserva>(Object.entries(NOMES_SITUACAO), f.situacao),
      });
      return {
        cabecalho: ["Hóspede", "Quarto", "Entrada", "Saída", "Situação", "Diárias"],
        linhas: linhas.map((r) => [
          r.hospede,
          r.quarto,
          formatarData(r.entrada),
          formatarData(r.saida),
          NOMES_SITUACAO[r.situacao],
          formatarBRL(r.total),
        ]),
        totais: [
          ["Reservas", String(linhas.length)],
          ["Diárias", formatarBRL(linhas.reduce((s, r) => s + r.total, 0))],
        ],
      };
    },
  },
  ocupacao: {
    titulo: "Ocupação e diária média",
    descricao: "Noites vendidas sobre a capacidade. Canceladas e não comparecimentos ficam de fora.",
    permissao: "relatorios.operacionais",
    async carregar(ator, f) {
      const o = await relatorioOcupacao(ator, f);
      return {
        cabecalho: ["Quartos ativos", "Dias", "Noites vendidas", "Ocupação", "Diária média", "Receita de diárias"],
        linhas: [
          [
            String(o.quartos),
            String(o.dias),
            String(o.noitesVendidas),
            porcento.format(o.taxa),
            formatarBRL(o.diariaMedia),
            formatarBRL(o.receitaNoites),
          ],
        ],
        totais: [
          ["Ocupação", porcento.format(o.taxa)],
          ["Diária média", formatarBRL(o.diariaMedia)],
        ],
      };
    },
  },
  movimentacoes: {
    titulo: "Movimentações financeiras",
    descricao: "Recebimentos por forma (estornos já descontados) e despesas pagas por categoria.",
    permissao: "relatorios.financeiros",
    async carregar(ator, f) {
      const m = await relatorioMovimentacoes(ator, f);
      return {
        cabecalho: ["Tipo", "Descrição", "Valor"],
        linhas: [
          ...Object.entries(m.entradas).map(([forma, valor]) => ["Entrada", NOMES_FORMA[forma] ?? forma, formatarBRL(valor)]),
          ...m.saidas.map((s) => ["Saída", s.categoria, formatarBRL(-s.valor)]),
        ],
        totais: [
          ["Entradas", formatarBRL(m.totalEntradas)],
          ["Saídas", formatarBRL(m.totalSaidas)],
          ["Saldo", formatarBRL(m.saldo)],
        ],
      };
    },
  },
  parcelas: {
    titulo: "Parcelas a receber",
    descricao: "Parcelas do cartão com data prevista no período.",
    permissao: "relatorios.financeiros",
    situacoes: SITUACOES_PARCELA,
    async carregar(ator, f) {
      const linhas = await relatorioParcelas(ator, {
        ...f,
        situacao: situacaoValida<"pendente" | "recebida" | "cancelada">(SITUACOES_PARCELA, f.situacao),
      });
      return {
        cabecalho: ["Hóspede", "Parcela", "Prevista", "Bruto", "Líquido", "Situação"],
        linhas: linhas.map((p) => [
          p.hospede,
          `${p.numero}/${p.quantidade ?? 1}`,
          formatarData(p.prevista),
          formatarBRL(p.bruto),
          formatarBRL(p.liquido),
          nomeParcela[p.situacao],
        ]),
        totais: [
          ["Bruto", formatarBRL(linhas.reduce((s, p) => s + p.bruto, 0))],
          ["Líquido", formatarBRL(linhas.reduce((s, p) => s + p.liquido, 0))],
        ],
      };
    },
  },
  turnos: {
    titulo: "Turnos de caixa",
    descricao: "Turnos fechados que abriram no período, com o valor esperado, o contado e a diferença.",
    permissao: "relatorios.financeiros",
    async carregar(ator, f) {
      const linhas = await relatorioTurnos(ator, f);
      return {
        cabecalho: ["Operador", "Abertura", "Fechamento", "Inicial", "Esperado", "Contado", "Diferença"],
        linhas: linhas.map((t) => [
          t.operador ?? "",
          formatarDataHora(t.abertoEm),
          formatarDataHora(t.fechadoEm),
          formatarBRL(t.valorInicial),
          formatarBRL(t.esperado),
          formatarBRL(t.contado),
          formatarBRL(t.diferenca),
        ]),
        totais: [["Diferença no período", formatarBRL(linhas.reduce((s, t) => s + t.diferenca, 0))]],
      };
    },
  },
};

// Período padrão: do primeiro dia do mês até hoje.
export function filtroDe(params: { de?: string; ate?: string; situacao?: string }): Filtro {
  const hoje = hojeBrasil();
  return { de: params.de || `${hoje.slice(0, 8)}01`, ate: params.ate || hoje, situacao: params.situacao || undefined };
}
