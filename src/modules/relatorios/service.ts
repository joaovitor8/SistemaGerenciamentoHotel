// O que é: as consultas dos relatórios. Só leem as tabelas dos outros módulos (exceção prevista na spec).
// Onde é usado: telas e CSV em src/app/(painel)/relatorios e o dashboard.

import { z } from "zod";
import { db } from "@/lib/db";
import { adicionarDias, ehDataValida, hojeBrasil, noitesEntre, type DataISO } from "@/lib/datas";
import { validar } from "@/lib/validacao";
import { exigirPermissao, type Ator } from "@/modules/acesso/service";
import { usuarios } from "@/modules/acesso/schema";
import { caixaTurnos, despesaCategorias, despesas } from "@/modules/caixa/schema";
import { FORMAS_PAGAMENTO, type FormaPagamento } from "@/modules/cobranca/pagamentos";
import { pagamentos, parcelas } from "@/modules/cobranca/schema";
import { hospedes } from "@/modules/hospedes/schema";
import { quartos } from "@/modules/quartos/schema";
import type { SituacaoReserva } from "@/modules/reservas/rules";
import { reservaNoites, reservas } from "@/modules/reservas/schema";
import { diariaMedia, taxaOcupacao } from "./rules";

export type Periodo = { de: DataISO; ate: DataISO };

// Situações que não contam como venda (spec: ficam fora da ocupação e da diária média).
export const NAO_VENDIDAS: SituacaoReserva[] = ["cancelada", "nao_compareceu"];

const periodo = z
  .object({
    de: z.string().refine(ehDataValida, "Informe a data inicial."),
    ate: z.string().refine(ehDataValida, "Informe a data final."),
  })
  .refine((p) => p.ate >= p.de, { message: "A data final não pode ser antes da inicial.", path: ["ate"] });

// O dia de Brasília de um instante gravado.
export const diaBrasil = (instante: Date): DataISO => hojeBrasil(instante);

// O dia de Brasília do instante está dentro do período.
function noPeriodo(instante: Date, p: Periodo): boolean {
  const dia = diaBrasil(instante);
  return dia >= p.de && dia <= p.ate;
}

const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Ocupação e diária média do período, só com noites vendidas.
export async function relatorioOcupacao(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.operacionais");
  return ocupacaoDoPeriodo(validar(periodo, entrada));
}

// O cálculo da ocupação, sem checar permissão. Usado também pelo dashboard.
export async function ocupacaoDoPeriodo(p: Periodo) {
  const quartosAtivos = (await db.colecao(quartos).listar((q) => q.ativo)).length;
  const vendidasIds = new Set(
    (await db.colecao(reservas).listar((r) => !NAO_VENDIDAS.includes(r.situacao))).map((r) => r.id),
  );
  const noites = await db
    .colecao(reservaNoites)
    .listar((n) => n.data >= p.de && n.data <= p.ate && vendidasIds.has(n.reservaId));
  const dias = noitesEntre(p.de, adicionarDias(p.ate, 1)).length;
  const soma = noites.reduce((s, n) => s + n.valor, 0);
  return {
    ...p,
    dias,
    quartos: quartosAtivos,
    noitesVendidas: noites.length,
    receitaNoites: soma,
    taxa: taxaOcupacao(noites.length, quartosAtivos, dias),
    diariaMedia: diariaMedia(soma, noites.length),
  };
}

// Reservas que têm alguma noite no período, com hóspede, quarto e total das diárias.
export async function relatorioReservas(ator: Ator, entrada: Periodo & { situacao?: SituacaoReserva }) {
  exigirPermissao(ator, "relatorios.operacionais");
  const p = validar(periodo, entrada);
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const numeros = new Map((await db.colecao(quartos).listar()).map((q) => [q.id, q.numero]));
  const totais = new Map<string, number>();
  for (const n of await db.colecao(reservaNoites).listar())
    totais.set(n.reservaId, (totais.get(n.reservaId) ?? 0) + n.valor);
  const linhas = (
    await db
      .colecao(reservas)
      .listar(
        (r) =>
          r.entrada <= p.ate &&
          r.saida > p.de &&
          (!entrada.situacao || r.situacao === entrada.situacao) &&
          nomes.has(r.titularId) &&
          numeros.has(r.quartoId),
      )
  )
    .map((r) => ({
      id: r.id,
      hospede: nomes.get(r.titularId)!,
      quarto: numeros.get(r.quartoId)!,
      entrada: r.entrada,
      saida: r.saida,
      situacao: r.situacao,
      total: totais.get(r.id) ?? 0,
    }))
    .sort((a, b) => porTexto(a.entrada, b.entrada) || porTexto(a.quarto, b.quarto));
  // Cancelada e não comparecimento não cobram diárias (mesma regra da conta).
  return linhas.map((r) => (NAO_VENDIDAS.includes(r.situacao) ? { ...r, total: 0 } : r));
}

// Entradas por forma (estornos abatem), saídas por categoria (despesas pagas) e o saldo do período.
export async function relatorioMovimentacoes(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.financeiros");
  const p = validar(periodo, entrada);
  const entradas = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f, 0])) as Record<FormaPagamento, number>;
  for (const pg of await db.colecao(pagamentos).listar((x) => noPeriodo(x.criadoEm, p)))
    entradas[pg.forma] += pg.valor;
  const nomeCategoria = new Map((await db.colecao(despesaCategorias).listar()).map((c) => [c.id, c.nome]));
  const porCategoria = new Map<string, number>();
  const pagas = await db
    .colecao(despesas)
    .listar((d) => d.situacao === "paga" && d.pagaEm !== null && noPeriodo(d.pagaEm, p) && nomeCategoria.has(d.categoriaId));
  for (const d of pagas) {
    const nome = nomeCategoria.get(d.categoriaId)!;
    porCategoria.set(nome, (porCategoria.get(nome) ?? 0) + d.valor);
  }
  const saidas = [...porCategoria]
    .map(([categoria, valor]) => ({ categoria, valor }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria, "pt-BR"));
  const totalEntradas = Object.values(entradas).reduce((s, v) => s + v, 0);
  const totalSaidas = saidas.reduce((s, l) => s + l.valor, 0);
  return { ...p, entradas, saidas, totalEntradas, totalSaidas, saldo: totalEntradas - totalSaidas };
}

// Parcelas do cartão com data prevista no período.
export async function relatorioParcelas(
  ator: Ator,
  entrada: Periodo & { situacao?: "pendente" | "recebida" | "cancelada" },
) {
  exigirPermissao(ator, "relatorios.financeiros");
  const p = validar(periodo, entrada);
  const porPagamento = new Map((await db.colecao(pagamentos).listar()).map((pg) => [pg.id, pg]));
  const porReserva = new Map((await db.colecao(reservas).listar()).map((r) => [r.id, r]));
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  return (
    await db
      .colecao(parcelas)
      .listar((x) => x.prevista >= p.de && x.prevista <= p.ate && (!entrada.situacao || x.situacao === entrada.situacao))
  )
    .flatMap((x) => {
      const pg = porPagamento.get(x.pagamentoId);
      const r = pg && porReserva.get(pg.reservaId);
      if (!pg || !r || !nomes.has(r.titularId)) return [];
      return [
        {
          id: x.id,
          hospede: nomes.get(r.titularId)!,
          reservaId: r.id,
          numero: x.numero,
          quantidade: pg.parcelas,
          prevista: x.prevista,
          bruto: x.bruto,
          liquido: x.liquido,
          situacao: x.situacao,
        },
      ];
    })
    .sort((a, b) => porTexto(a.prevista, b.prevista) || a.numero - b.numero);
}

// Turnos de caixa fechados que abriram no período, com o que foi registrado no fechamento.
export async function relatorioTurnos(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.financeiros");
  const p = validar(periodo, entrada);
  const nomes = new Map((await db.colecao(usuarios).listar()).map((u) => [u.id, u.nome]));
  const turnos = (await db.colecao(caixaTurnos).listar((t) => t.fechadoEm !== null && noPeriodo(t.abertoEm, p))).sort(
    (a, b) => a.abertoEm.getTime() - b.abertoEm.getTime(),
  );
  // Turnos fechados sempre têm os três valores; o "?? 0" só satisfaz o tipo.
  return turnos.map((t) => ({
    id: t.id,
    operador: nomes.get(t.abertoPor) ?? null,
    abertoEm: t.abertoEm,
    fechadoEm: t.fechadoEm!,
    valorInicial: t.valorInicial,
    esperado: t.valorEsperado ?? 0,
    contado: t.valorContado ?? 0,
    diferenca: t.diferenca ?? 0,
  }));
}
