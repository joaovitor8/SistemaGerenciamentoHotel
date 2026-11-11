// O que é: os números do dashboard (página inicial do painel).
// Onde é usado: src/app/(painel)/page.tsx.

import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil, type DataISO } from "@/lib/datas";
import { exigirPermissao, type Ator } from "@/modules/acesso/service";
import { contaLancamentos, pagamentos, parcelas } from "@/modules/cobranca/schema";
import { quartosDoDia } from "@/modules/hospedagens/service";
import { hospedes } from "@/modules/hospedes/schema";
import type { StatusQuarto } from "@/modules/quartos/rules";
import { quartos } from "@/modules/quartos/schema";
import { reservaNoites, reservas } from "@/modules/reservas/schema";
import { diaBrasil, ocupacaoDoPeriodo } from "./service";

type Pessoa = { reservaId: string; hospede: string; quarto: string; entrada: DataISO; saida: DataISO };

export type Dashboard = {
  hoje: DataISO;
  chegadas: Pessoa[];
  saidas: Pessoa[];
  saidasAtrasadas: Pessoa[];
  ocupacaoHoje: number;
  quartosPorStatus: Record<StatusQuarto, number>;
  limpezasPendentes: number;
  // Só com relatorios.financeiros:
  receitaDia?: number;
  receitaMes?: number;
  saldosEmAberto?: number;
  parcelasPrevistas?: number;
};

// Soma de pagamentos (estornos abatem) cujo dia em Brasília cai no intervalo.
async function receita(de: DataISO, ate: DataISO): Promise<number> {
  const [l] = await db
    .select({ total: sql<string>`coalesce(sum(${pagamentos.valor}), 0)` })
    .from(pagamentos)
    .where(sql`${diaBrasil(pagamentos.criadoEm)} between ${de}::date and ${ate}::date`);
  return Number(l.total);
}

// Soma dos saldos positivos das contas de quem está hospedado ou já saiu.
async function saldosEmAberto(): Promise<number> {
  const saldo = sql`
    (select coalesce(sum(${reservaNoites.valor}), 0) from ${reservaNoites} where ${reservaNoites.reservaId} = ${reservas.id})
    + (select coalesce(sum(case when ${contaLancamentos.tipo} = 'extra' then ${contaLancamentos.valor} else -${contaLancamentos.valor} end), 0)
       from ${contaLancamentos} where ${contaLancamentos.reservaId} = ${reservas.id})
    - (select coalesce(sum(${pagamentos.valor}), 0) from ${pagamentos} where ${pagamentos.reservaId} = ${reservas.id})`;
  const [l] = await db
    .select({ total: sql<string>`coalesce(sum(greatest(${saldo}, 0)), 0)` })
    .from(reservas)
    .where(inArray(reservas.situacao, ["em_hospedagem", "concluida"]));
  return Number(l.total);
}

// Reservas com hóspede e quarto, para as listas de chegadas e saídas.
function pessoas(onde: ReturnType<typeof and>): Promise<Pessoa[]> {
  return db
    .select({
      reservaId: reservas.id,
      hospede: hospedes.nome,
      quarto: quartos.numero,
      entrada: reservas.entrada,
      saida: reservas.saida,
    })
    .from(reservas)
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(onde)
    .orderBy(asc(reservas.entrada), asc(quartos.numero));
}

// O resumo do dia. Os números financeiros só vêm para quem tem relatórios financeiros.
export async function dadosDashboard(ator: Ator, hoje: DataISO = hojeBrasil()): Promise<Dashboard> {
  exigirPermissao(ator, "dashboard.ver");
  const [quartosHoje, chegadas, emCasa, ocupacao] = await Promise.all([
    quartosDoDia(hoje),
    pessoas(
      and(inArray(reservas.situacao, ["pendente", "confirmada"]), lte(reservas.entrada, hoje), sql`${reservas.saida} > ${hoje}::date`),
    ),
    pessoas(and(eq(reservas.situacao, "em_hospedagem"), lte(reservas.saida, hoje))),
    ocupacaoDoPeriodo({ de: hoje, ate: hoje }),
  ]);
  const quartosPorStatus: Record<StatusQuarto, number> = { ocupado: 0, manutencao: 0, limpeza: 0, reservado: 0, disponivel: 0 };
  for (const q of quartosHoje) quartosPorStatus[q.status]++;
  const base = {
    hoje,
    chegadas,
    saidas: emCasa.filter((p) => p.saida === hoje),
    saidasAtrasadas: emCasa.filter((p) => p.saida < hoje),
    ocupacaoHoje: ocupacao.taxa,
    quartosPorStatus,
    limpezasPendentes: quartosHoje.filter((q) => q.situacao === "limpeza").length,
  };
  if (!ator.permissoes.has("relatorios.financeiros")) return base;

  const [receitaDia, receitaMes, saldos, [previstas]] = await Promise.all([
    receita(hoje, hoje),
    receita(`${hoje.slice(0, 8)}01`, hoje),
    saldosEmAberto(),
    db
      .select({ total: sql<string>`coalesce(sum(${parcelas.liquido}), 0)` })
      .from(parcelas)
      .where(and(eq(parcelas.situacao, "pendente"), gte(parcelas.prevista, hoje), lte(parcelas.prevista, adicionarDias(hoje, 30)))),
  ]);
  return { ...base, receitaDia, receitaMes, saldosEmAberto: saldos, parcelasPrevistas: Number(previstas.total) };
}
