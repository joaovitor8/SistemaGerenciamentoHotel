// O que é: reserva o quarto num período e recusa conflitos, inclusive em gravações simultâneas.
// Onde é usado: só dentro do módulo de reservas (service.ts).
//
// A verificação e a gravação rodam na mesma transação, e as transações rodam uma por vez:
// duas pessoas nunca conseguem ocupar o mesmo quarto no mesmo período.

import type { Db } from "@/lib/db";
import { adicionarDias, formatarData, type DataISO } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { obterQuarto } from "@/modules/quartos/service";
import { alocacoes, reservas } from "./schema";

type Periodo = { quartoId: string; entrada: DataISO; saida: DataISO };

const INDISPONIVEL = "QUARTO_INDISPONIVEL";

// Procura outra alocação ativa no período e explica o conflito com quarto, datas e link.
async function garantirLivre(tx: Db, p: Periodo, ignorarId?: string): Promise<void> {
  // Períodos meio-abertos [entrada, saida): a saída de um dia pode ser a entrada de outro.
  const conflito = await tx
    .colecao(alocacoes)
    .buscar(
      (a) => a.quartoId === p.quartoId && a.ativa && a.id !== ignorarId && a.entrada < p.saida && p.entrada < a.saida,
    );
  if (!conflito) return;
  const quarto = await obterQuarto(tx, p.quartoId);
  if (conflito.tipo === "bloqueio")
    throw new ErroNegocio(
      INDISPONIVEL,
      `Quarto ${quarto.numero} em manutenção de ${formatarData(conflito.entrada)} a ${formatarData(adicionarDias(conflito.saida, -1))}` +
        (conflito.motivo ? ` (${conflito.motivo}).` : "."),
    );
  const reserva = await tx.colecao(reservas).buscar((r) => r.alocacaoId === conflito.id);
  throw new ErroNegocio(
    INDISPONIVEL,
    `Quarto ${quarto.numero} já reservado de ${formatarData(conflito.entrada)} a ${formatarData(conflito.saida)}.`,
    reserva ? `/reservas/${reserva.id}` : undefined,
  );
}

// Ocupa o quarto no período. Lança QUARTO_INDISPONIVEL se houver conflito.
export async function alocar(
  tx: Db,
  a: Periodo & { tipo: "reserva" | "bloqueio"; motivo?: string },
): Promise<{ id: string }> {
  return tx.transacao(async (t) => {
    await garantirLivre(t, a);
    const nova = await t.colecao(alocacoes).inserir(a);
    return { id: nova.id };
  });
}

// Muda o quarto ou o período de uma alocação, sem conflitar com ela mesma.
export async function moverAlocacao(tx: Db, id: string, novo: Periodo): Promise<void> {
  await tx.transacao(async (t) => {
    await garantirLivre(t, novo, id);
    await t.colecao(alocacoes).atualizar(id, novo);
  });
}

// Libera o período, como no cancelamento.
export async function desativarAlocacao(tx: Db, id: string): Promise<void> {
  await tx.colecao(alocacoes).atualizar(id, { ativa: false });
}

// Busca uma alocação pelo id. Usado ao mover ou encurtar reservas.
export async function obterAlocacao(tx: Db, id: string) {
  return (await tx.colecao(alocacoes).buscar(id))!;
}
