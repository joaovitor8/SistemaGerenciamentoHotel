// O que é: reserva o quarto num período e recusa conflitos, inclusive em gravações simultâneas.
// Onde é usado: só dentro do módulo de reservas (service.ts).

import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { adicionarDias, formatarData, type DataISO } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { obterQuarto } from "@/modules/quartos/service";
import { alocacoes, reservas } from "./schema";

type Periodo = { quartoId: string; entrada: DataISO; saida: DataISO };

const INDISPONIVEL = "QUARTO_INDISPONIVEL";

// Diz se o erro do banco veio da regra que impede períodos sobrepostos.
function ehSobreposicao(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23P01";
}

// Procura outra alocação ativa no período e explica o conflito com quarto, datas e link.
async function garantirLivre(tx: Db, p: Periodo, ignorarId?: string): Promise<void> {
  const [conflito] = await tx
    .select({
      tipo: alocacoes.tipo,
      motivo: alocacoes.motivo,
      entrada: alocacoes.entrada,
      saida: alocacoes.saida,
      reservaId: reservas.id,
    })
    .from(alocacoes)
    .leftJoin(reservas, eq(reservas.alocacaoId, alocacoes.id))
    .where(
      and(
        eq(alocacoes.quartoId, p.quartoId),
        eq(alocacoes.ativa, true),
        sql`daterange(${alocacoes.entrada}, ${alocacoes.saida}, '[)') && daterange(${p.entrada}::date, ${p.saida}::date, '[)')`,
        ignorarId ? ne(alocacoes.id, ignorarId) : undefined,
      ),
    )
    .limit(1);
  if (!conflito) return;
  const quarto = await obterQuarto(tx, p.quartoId);
  if (conflito.tipo === "bloqueio")
    throw new ErroNegocio(
      INDISPONIVEL,
      `Quarto ${quarto.numero} em manutenção de ${formatarData(conflito.entrada)} a ${formatarData(adicionarDias(conflito.saida, -1))}` +
        (conflito.motivo ? ` (${conflito.motivo}).` : "."),
    );
  throw new ErroNegocio(
    INDISPONIVEL,
    `Quarto ${quarto.numero} já reservado de ${formatarData(conflito.entrada)} a ${formatarData(conflito.saida)}.`,
    conflito.reservaId ? `/reservas/${conflito.reservaId}` : undefined,
  );
}

// Converte a recusa do banco, que acontece quando outra pessoa grava ao mesmo tempo.
function traduzirCorrida(erro: unknown): never {
  if (ehSobreposicao(erro))
    throw new ErroNegocio(
      INDISPONIVEL,
      "O quarto acabou de ser ocupado nesse período por outra gravação. Atualize a página e escolha outro.",
    );
  throw erro;
}

// Ocupa o quarto no período. Lança QUARTO_INDISPONIVEL se houver conflito.
export async function alocar(
  tx: Db,
  a: Periodo & { tipo: "reserva" | "bloqueio"; motivo?: string },
): Promise<{ id: string }> {
  await garantirLivre(tx, a);
  try {
    // Ponto de salvamento: a recusa do banco não invalida a transação de quem chamou.
    return await tx.transaction(async (t) => {
      const [nova] = await t.insert(alocacoes).values(a).returning({ id: alocacoes.id });
      return nova;
    });
  } catch (erro) {
    traduzirCorrida(erro);
  }
}

// Muda o quarto ou o período de uma alocação, sem conflitar com ela mesma.
export async function moverAlocacao(tx: Db, id: string, novo: Periodo): Promise<void> {
  await garantirLivre(tx, novo, id);
  try {
    await tx.transaction(async (t) => {
      await t.update(alocacoes).set(novo).where(eq(alocacoes.id, id));
    });
  } catch (erro) {
    traduzirCorrida(erro);
  }
}

// Libera o período, como no cancelamento.
export async function desativarAlocacao(tx: Db, id: string): Promise<void> {
  await tx.update(alocacoes).set({ ativa: false }).where(eq(alocacoes.id, id));
}

// Busca uma alocação pelo id. Usado ao mover ou encurtar reservas.
export async function obterAlocacao(tx: Db, id: string) {
  const [alocacao] = await tx.select().from(alocacoes).where(eq(alocacoes.id, id));
  return alocacao;
}
