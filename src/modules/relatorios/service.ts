// O que é: as consultas dos relatórios. Só leem as tabelas dos outros módulos (exceção prevista na spec).
// Onde é usado: telas e CSV em src/app/(painel)/relatorios e o dashboard.

import { and, asc, count, eq, gte, isNotNull, lte, notInArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/lib/db";
import { adicionarDias, ehDataValida, noitesEntre, type DataISO } from "@/lib/datas";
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

// O dia de Brasília de um instante gravado no banco.
export function diaBrasil(coluna: AnyPgColumn): SQL {
  return sql`(${coluna} AT TIME ZONE 'America/Sao_Paulo')::date`;
}

// Filtro "o dia de Brasília da coluna está dentro do período".
function noPeriodo(coluna: AnyPgColumn, p: Periodo): SQL {
  return sql`${diaBrasil(coluna)} between ${p.de}::date and ${p.ate}::date`;
}

// Ocupação e diária média do período, só com noites vendidas.
export async function relatorioOcupacao(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.operacionais");
  return ocupacaoDoPeriodo(validar(periodo, entrada));
}

// O cálculo da ocupação, sem checar permissão. Usado também pelo dashboard.
export async function ocupacaoDoPeriodo(p: Periodo) {
  const [[{ total: quartosAtivos }], [noites]] = await Promise.all([
    db.select({ total: count() }).from(quartos).where(eq(quartos.ativo, true)),
    db
      .select({ vendidas: count(), soma: sql<string>`coalesce(sum(${reservaNoites.valor}), 0)` })
      .from(reservaNoites)
      .innerJoin(reservas, eq(reservas.id, reservaNoites.reservaId))
      .where(
        and(gte(reservaNoites.data, p.de), lte(reservaNoites.data, p.ate), notInArray(reservas.situacao, NAO_VENDIDAS)),
      ),
  ]);
  const dias = noitesEntre(p.de, adicionarDias(p.ate, 1)).length;
  const soma = Number(noites.soma);
  return {
    ...p,
    dias,
    quartos: quartosAtivos,
    noitesVendidas: noites.vendidas,
    receitaNoites: soma,
    taxa: taxaOcupacao(noites.vendidas, quartosAtivos, dias),
    diariaMedia: diariaMedia(soma, noites.vendidas),
  };
}

// Reservas que têm alguma noite no período, com hóspede, quarto e total das diárias.
export async function relatorioReservas(ator: Ator, entrada: Periodo & { situacao?: SituacaoReserva }) {
  exigirPermissao(ator, "relatorios.operacionais");
  const p = validar(periodo, entrada);
  const linhas = await db
    .select({
      id: reservas.id,
      hospede: hospedes.nome,
      quarto: quartos.numero,
      entrada: reservas.entrada,
      saida: reservas.saida,
      situacao: reservas.situacao,
      total: sql<number>`(select coalesce(sum(${reservaNoites.valor}), 0) from ${reservaNoites} where ${reservaNoites.reservaId} = ${reservas.id})`.mapWith(
        Number,
      ),
    })
    .from(reservas)
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(
      and(
        lte(reservas.entrada, p.ate),
        sql`${reservas.saida} > ${p.de}::date`,
        entrada.situacao ? eq(reservas.situacao, entrada.situacao) : undefined,
      ),
    )
    .orderBy(asc(reservas.entrada), asc(quartos.numero));
  // Cancelada e não comparecimento não cobram diárias (mesma regra da conta).
  return linhas.map((r) => (NAO_VENDIDAS.includes(r.situacao) ? { ...r, total: 0 } : r));
}

// Entradas por forma (estornos abatem), saídas por categoria (despesas pagas) e o saldo do período.
export async function relatorioMovimentacoes(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.financeiros");
  const p = validar(periodo, entrada);
  const [porForma, porCategoria] = await Promise.all([
    db
      .select({ forma: pagamentos.forma, valor: sql<string>`sum(${pagamentos.valor})` })
      .from(pagamentos)
      .where(noPeriodo(pagamentos.criadoEm, p))
      .groupBy(pagamentos.forma),
    db
      .select({ categoria: despesaCategorias.nome, valor: sql<string>`sum(${despesas.valor})` })
      .from(despesas)
      .innerJoin(despesaCategorias, eq(despesaCategorias.id, despesas.categoriaId))
      .where(and(eq(despesas.situacao, "paga"), isNotNull(despesas.pagaEm), noPeriodo(despesas.pagaEm, p)))
      .groupBy(despesaCategorias.nome)
      .orderBy(asc(despesaCategorias.nome)),
  ]);
  const entradas = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f, 0])) as Record<FormaPagamento, number>;
  for (const l of porForma) entradas[l.forma] = Number(l.valor);
  const saidas = porCategoria.map((l) => ({ categoria: l.categoria, valor: Number(l.valor) }));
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
  return db
    .select({
      id: parcelas.id,
      hospede: hospedes.nome,
      reservaId: reservas.id,
      numero: parcelas.numero,
      quantidade: pagamentos.parcelas,
      prevista: parcelas.prevista,
      bruto: parcelas.bruto,
      liquido: parcelas.liquido,
      situacao: parcelas.situacao,
    })
    .from(parcelas)
    .innerJoin(pagamentos, eq(pagamentos.id, parcelas.pagamentoId))
    .innerJoin(reservas, eq(reservas.id, pagamentos.reservaId))
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .where(
      and(
        gte(parcelas.prevista, p.de),
        lte(parcelas.prevista, p.ate),
        entrada.situacao ? eq(parcelas.situacao, entrada.situacao) : undefined,
      ),
    )
    .orderBy(asc(parcelas.prevista), asc(parcelas.numero));
}

// Turnos de caixa fechados que abriram no período, com o que foi registrado no fechamento.
export async function relatorioTurnos(ator: Ator, entrada: Periodo) {
  exigirPermissao(ator, "relatorios.financeiros");
  const p = validar(periodo, entrada);
  const linhas = await db
    .select({
      id: caixaTurnos.id,
      operador: usuarios.nome,
      abertoEm: caixaTurnos.abertoEm,
      fechadoEm: caixaTurnos.fechadoEm,
      valorInicial: caixaTurnos.valorInicial,
      esperado: caixaTurnos.valorEsperado,
      contado: caixaTurnos.valorContado,
      diferenca: caixaTurnos.diferenca,
    })
    .from(caixaTurnos)
    .leftJoin(usuarios, eq(usuarios.id, caixaTurnos.abertoPor))
    .where(and(isNotNull(caixaTurnos.fechadoEm), noPeriodo(caixaTurnos.abertoEm, p)))
    .orderBy(asc(caixaTurnos.abertoEm));
  // Turnos fechados sempre têm os três valores; o "?? 0" só satisfaz o tipo.
  return linhas.map((t) => ({
    ...t,
    fechadoEm: t.fechadoEm!,
    esperado: t.esperado ?? 0,
    contado: t.contado ?? 0,
    diferenca: t.diferenca ?? 0,
  }));
}
