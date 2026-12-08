// O que é: os números do dashboard (página inicial do painel).
// Onde é usado: src/app/(painel)/page.tsx.

import { db, type DocDe } from "@/lib/db";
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
  const lista = await db.colecao(pagamentos).listar((p) => {
    const dia = diaBrasil(p.criadoEm);
    return dia >= de && dia <= ate;
  });
  return lista.reduce((s, p) => s + p.valor, 0);
}

// Soma dos saldos positivos das contas de quem está hospedado ou já saiu.
async function saldosEmAberto(): Promise<number> {
  const saldo = new Map<string, number>();
  const somar = (reservaId: string, valor: number) => saldo.set(reservaId, (saldo.get(reservaId) ?? 0) + valor);
  for (const n of await db.colecao(reservaNoites).listar()) somar(n.reservaId, n.valor);
  for (const l of await db.colecao(contaLancamentos).listar()) somar(l.reservaId, l.tipo === "extra" ? l.valor : -l.valor);
  for (const p of await db.colecao(pagamentos).listar()) somar(p.reservaId, -p.valor);
  const alvo = await db.colecao(reservas).listar((r) => r.situacao === "em_hospedagem" || r.situacao === "concluida");
  return alvo.reduce((s, r) => s + Math.max(saldo.get(r.id) ?? 0, 0), 0);
}

// Reservas com hóspede e quarto, para as listas de chegadas e saídas.
async function pessoas(onde: (r: DocDe<typeof reservas>) => boolean): Promise<Pessoa[]> {
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const numeros = new Map((await db.colecao(quartos).listar()).map((q) => [q.id, q.numero]));
  const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return (await db.colecao(reservas).listar((r) => onde(r) && nomes.has(r.titularId) && numeros.has(r.quartoId)))
    .map((r) => ({
      reservaId: r.id,
      hospede: nomes.get(r.titularId)!,
      quarto: numeros.get(r.quartoId)!,
      entrada: r.entrada,
      saida: r.saida,
    }))
    .sort((a, b) => porTexto(a.entrada, b.entrada) || porTexto(a.quarto, b.quarto));
}

// O resumo do dia. Os números financeiros só vêm para quem tem relatórios financeiros.
export async function dadosDashboard(ator: Ator, hoje: DataISO = hojeBrasil()): Promise<Dashboard> {
  exigirPermissao(ator, "dashboard.ver");
  const [quartosHoje, chegadas, emCasa, ocupacao] = await Promise.all([
    quartosDoDia(hoje),
    pessoas((r) => (r.situacao === "pendente" || r.situacao === "confirmada") && r.entrada <= hoje && r.saida > hoje),
    pessoas((r) => r.situacao === "em_hospedagem" && r.saida <= hoje),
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

  const [receitaDia, receitaMes, saldos, previstas] = await Promise.all([
    receita(hoje, hoje),
    receita(`${hoje.slice(0, 8)}01`, hoje),
    saldosEmAberto(),
    db
      .colecao(parcelas)
      .listar((x) => x.situacao === "pendente" && x.prevista >= hoje && x.prevista <= adicionarDias(hoje, 30)),
  ]);
  return { ...base, receitaDia, receitaMes, saldosEmAberto: saldos, parcelasPrevistas: previstas.reduce((s, x) => s + x.liquido, 0) };
}
