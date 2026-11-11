// O que é: check-in, check-out e o painel de quartos.
// Onde é usado: telas de reservas, quartos e hospedagens.
// Consultas de tela leem as tabelas de reservas, hóspedes e quartos só para mostrar dados (sem alterar).

import { and, asc, count, desc, eq, gt, ilike, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { adicionarDias, ehDataValida, formatarData, hojeBrasil, type DataISO } from "@/lib/datas";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { hospedes } from "@/modules/hospedes/schema";
import { hospedeTemDocumento } from "@/modules/hospedes/service";
import { resumoDaConta } from "@/modules/cobranca/service";
import { formatarBRL } from "@/lib/dinheiro";
import { statusDoQuarto, type StatusQuarto } from "@/modules/quartos/rules";
import { categorias, quartos } from "@/modules/quartos/schema";
import { marcarEmLimpeza } from "@/modules/quartos/service";
import { alocacoes, reservas } from "@/modules/reservas/schema";
import {
  criarReserva,
  encurtarEstadia,
  exigirQuartoDesocupado,
  exigirQuartoParaHospedes,
  exigirTransicao,
  marcarConcluida,
  marcarEmHospedagem,
  obterReservaInterna,
  travarReserva,
} from "@/modules/reservas/service";
import { hospedagemAcompanhantes, hospedagens } from "./schema";

export type Acompanhante = { nome: string; documento?: string; nascimento?: DataISO };
export type Hospedagem = typeof hospedagens.$inferSelect & {
  acompanhantes: (typeof hospedagemAcompanhantes.$inferSelect)[];
};

const esquemaAcompanhantes = z
  .array(
    z.object({
      nome: z.string().trim().min(1, "Informe o nome do acompanhante."),
      documento: z
        .string()
        .trim()
        .optional()
        .transform((v) => v || null),
      nascimento: z
        .string()
        .optional()
        .transform((v) => v || null)
        .refine((v) => v === null || ehDataValida(v), "Data de nascimento inválida."),
    }),
  )
  .max(49, "Informe até 49 acompanhantes.");

// Faz o check-in: confere período, documento, capacidade e quarto, e abre a hospedagem.
export async function fazerCheckin(
  ator: Ator,
  entrada: { reservaId: string; acompanhantes: Acompanhante[] },
  tx: Db = db,
): Promise<Hospedagem> {
  exigirPermissao(ator, "hospedagens.checkin");
  const dados = validar(z.object({ reservaId: z.string(), acompanhantes: esquemaAcompanhantes }), entrada);
  return tx.transaction(async (t) => {
    await travarReserva(t, dados.reservaId);
    const reserva = await obterReservaInterna(t, dados.reservaId);
    exigirTransicao(reserva.situacao, "em_hospedagem");
    const hoje = hojeBrasil();
    if (hoje < reserva.entrada)
      throw new ErroNegocio(
        "FORA_DO_PERIODO",
        `A entrada desta reserva é ${formatarData(reserva.entrada)}. Para adiantar, altere as datas primeiro.`,
      );
    if (hoje >= reserva.saida)
      throw new ErroNegocio("FORA_DO_PERIODO", "O período desta reserva já terminou. Altere as datas primeiro.");
    if (!(await hospedeTemDocumento(t, reserva.titularId)))
      throw new ErroNegocio(
        "HOSPEDE_SEM_DOCUMENTO",
        "Cadastre o CPF ou o passaporte do titular antes do check-in.",
        `/hospedes/${reserva.titularId}`,
      );
    const { quarto } = await exigirQuartoParaHospedes(t, reserva.quartoId, dados.acompanhantes.length + 1);
    await exigirQuartoDesocupado(t, quarto.id, quarto.numero, reserva.id);
    if (quarto.situacao === "limpeza" && !ator.permissoes.has("hospedagens.checkin_quarto_em_limpeza"))
      throw new ErroNegocio(
        "QUARTO_EM_LIMPEZA",
        `O quarto ${quarto.numero} ainda está em limpeza. Peça à governança para liberar.`,
      );
    await marcarEmHospedagem(t, reserva.id, dados.acompanhantes.length + 1);
    const [hospedagem] = await t
      .insert(hospedagens)
      .values({ reservaId: reserva.id, checkinPor: ator.usuarioId })
      .returning();
    const acompanhantes = dados.acompanhantes.length
      ? await t
          .insert(hospedagemAcompanhantes)
          .values(dados.acompanhantes.map((a) => ({ hospedagemId: hospedagem.id, ...a })))
          .returning()
      : [];
    return { ...hospedagem, acompanhantes };
  });
}

// Chegada sem reserva: cria a reserva para hoje e faz o check-in na mesma transação.
export async function checkinSemReserva(
  ator: Ator,
  entrada: {
    titularId: string;
    quartoId: string;
    saida: DataISO;
    numeroHospedes: number;
    acompanhantes: Acompanhante[];
  },
): Promise<Hospedagem> {
  exigirPermissao(ator, "reservas.criar");
  exigirPermissao(ator, "hospedagens.checkin");
  return db.transaction(async (tx) => {
    const reserva = await criarReserva(
      ator,
      {
        titularId: entrada.titularId,
        quartoId: entrada.quartoId,
        entrada: hojeBrasil(),
        saida: entrada.saida,
        numeroHospedes: entrada.numeroHospedes,
        situacao: "confirmada",
      },
      tx,
    );
    return fazerCheckin(ator, { reservaId: reserva.id, acompanhantes: entrada.acompanhantes }, tx);
  });
}

// Busca a hospedagem de uma reserva, se houver.
export async function obterHospedagemDaReserva(tx: Db, reservaId: string): Promise<Hospedagem | null> {
  const [hospedagem] = await tx.select().from(hospedagens).where(eq(hospedagens.reservaId, reservaId));
  if (!hospedagem) return null;
  const acompanhantes = await tx
    .select()
    .from(hospedagemAcompanhantes)
    .where(eq(hospedagemAcompanhantes.hospedagemId, hospedagem.id));
  return { ...hospedagem, acompanhantes };
}

// Hospedagens ainda abertas (sem check-out).
export function hospedagensAbertas(tx: Db) {
  return tx.select().from(hospedagens).where(isNull(hospedagens.checkoutEm));
}

// Faz o check-out. Na saída antecipada, as noites não usadas saem da conta, salvo decisão contrária.
export async function fazerCheckout(
  ator: Ator,
  entrada: { hospedagemId: string; manterNoitesNaoUsadas?: boolean },
  tx: Db = db,
): Promise<void> {
  exigirPermissao(ator, "hospedagens.checkout");
  const manter = entrada.manterNoitesNaoUsadas === true;
  if (manter) exigirPermissao(ator, "reservas.ajustar_valor");
  if (!z.uuid().safeParse(entrada.hospedagemId).success) throw new ErroNaoEncontrado("Hospedagem");
  await tx.transaction(async (t) => {
    const [hospedagem] = await t
      .select()
      .from(hospedagens)
      .where(eq(hospedagens.id, entrada.hospedagemId))
      .for("update");
    if (!hospedagem) throw new ErroNaoEncontrado("Hospedagem");
    if (hospedagem.checkoutEm)
      throw new ErroNegocio("HOSPEDAGEM_ENCERRADA", "O check-out desta hospedagem já foi feito.");
    await travarReserva(t, hospedagem.reservaId);
    const reserva = await obterReservaInterna(t, hospedagem.reservaId);
    const hoje = hojeBrasil();
    if (hoje > reserva.saida)
      throw new ErroNegocio(
        "SAIDA_ATRASADA",
        `A saída prevista era ${formatarData(reserva.saida)}. Prorrogue a estadia até hoje para incluir as noites a mais e depois faça o check-out.`,
      );
    if (hoje < reserva.saida) {
      // A estadia tem pelo menos uma noite, mesmo saindo no dia da entrada.
      const minima = adicionarDias(reserva.entrada, 1);
      const novaSaida = hoje > minima ? hoje : minima;
      if (novaSaida < reserva.saida) {
        await encurtarEstadia(t, reserva.id, novaSaida, manter);
        if (manter)
          await registrarAuditoria(t, {
            ator,
            acao: "hospedagem.manteve_noites",
            entidade: "reserva",
            entidadeId: reserva.id,
            depois: { saidaPrevista: reserva.saida, saidaReal: novaSaida },
          });
      }
    }
    // A conta é conferida depois de encurtar, porque as noites removidas mudam o total.
    const { saldo } = await resumoDaConta(t, reserva.id);
    if (saldo < 0)
      throw new ErroNegocio(
        "SALDO_A_DEVOLVER",
        `O hóspede tem ${formatarBRL(-saldo)} a receber de volta. Faça a devolução (estorno) antes do check-out.`,
      );
    if (saldo > 0) {
      if (!ator.permissoes.has("hospedagens.checkout_com_saldo"))
        throw new ErroNegocio(
          "SALDO_PENDENTE",
          `A conta tem ${formatarBRL(saldo)} em aberto. Receba o valor antes do check-out.`,
        );
      await registrarAuditoria(t, {
        ator,
        acao: "hospedagem.checkout_com_saldo",
        entidade: "reserva",
        entidadeId: reserva.id,
        depois: { saldo },
      });
    }
    await marcarConcluida(t, reserva.id);
    await marcarEmLimpeza(t, reserva.quartoId);
    await t
      .update(hospedagens)
      .set({ checkoutEm: new Date(), checkoutPor: ator.usuarioId })
      .where(eq(hospedagens.id, hospedagem.id));
  });
}

export type QuartoNoPainel = {
  quartoId: string;
  numero: string;
  categoria: string;
  situacao: "livre" | "limpeza";
  status: StatusQuarto;
  chegadaHoje: boolean;
  reservaId: string | null;
  hospedagemId: string | null;
  hospede: string | null;
  saidaPrevista: DataISO | null;
  bloqueioId: string | null;
  motivoBloqueio: string | null;
};

// Status de todos os quartos ativos hoje: ocupado, manutenção, limpeza, reservado ou disponível.
export async function painelQuartos(ator: Ator, hoje: DataISO = hojeBrasil()): Promise<QuartoNoPainel[]> {
  exigirPermissao(ator, "quartos.ver");
  return quartosDoDia(hoje);
}

// O mesmo cálculo do painel, sem checar permissão. Usado pelo dashboard (relatorios).
export async function quartosDoDia(hoje: DataISO): Promise<QuartoNoPainel[]> {
  const lista = await db
    .select({ quartoId: quartos.id, numero: quartos.numero, categoria: categorias.nome, situacao: quartos.situacao })
    .from(quartos)
    .innerJoin(categorias, eq(categorias.id, quartos.categoriaId))
    .where(eq(quartos.ativo, true))
    .orderBy(sql`length(${quartos.numero})`, asc(quartos.numero));
  const ocupados = await db
    .select({
      quartoId: reservas.quartoId,
      reservaId: reservas.id,
      hospedagemId: hospedagens.id,
      hospede: hospedes.nome,
      saida: reservas.saida,
    })
    .from(reservas)
    .innerJoin(hospedagens, and(eq(hospedagens.reservaId, reservas.id), isNull(hospedagens.checkoutEm)))
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .where(eq(reservas.situacao, "em_hospedagem"));
  const chegadas = await db
    .select({ quartoId: reservas.quartoId, reservaId: reservas.id, hospede: hospedes.nome, saida: reservas.saida })
    .from(reservas)
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .where(
      and(
        inArray(reservas.situacao, ["pendente", "confirmada"]),
        lte(reservas.entrada, hoje),
        gt(reservas.saida, hoje),
      ),
    );
  const bloqueios = await db
    .select({ quartoId: alocacoes.quartoId, id: alocacoes.id, motivo: alocacoes.motivo })
    .from(alocacoes)
    .where(
      and(
        eq(alocacoes.tipo, "bloqueio"),
        eq(alocacoes.ativa, true),
        lte(alocacoes.entrada, hoje),
        gt(alocacoes.saida, hoje),
      ),
    );
  return lista.map((q) => {
    const ocupado = ocupados.find((o) => o.quartoId === q.quartoId);
    const chegada = chegadas.find((c) => c.quartoId === q.quartoId);
    const bloqueio = bloqueios.find((b) => b.quartoId === q.quartoId);
    const quem = ocupado ?? chegada;
    return {
      ...q,
      status: statusDoQuarto({
        hospedagemAtiva: Boolean(ocupado),
        bloqueioHoje: Boolean(bloqueio),
        situacao: q.situacao,
        chegadaHoje: Boolean(chegada),
      }),
      chegadaHoje: Boolean(chegada),
      reservaId: quem?.reservaId ?? null,
      hospedagemId: ocupado?.hospedagemId ?? null,
      hospede: quem?.hospede ?? null,
      saidaPrevista: quem?.saida ?? null,
      bloqueioId: bloqueio?.id ?? null,
      motivoBloqueio: bloqueio?.motivo ?? null,
    };
  });
}

// Base das listas de hospedagens abertas, com quarto e hóspede.
function hospedagensAbertasComDados() {
  return db
    .select({
      hospedagemId: hospedagens.id,
      reservaId: reservas.id,
      quarto: quartos.numero,
      hospede: hospedes.nome,
      entrada: reservas.entrada,
      saida: reservas.saida,
    })
    .from(hospedagens)
    .innerJoin(reservas, eq(reservas.id, hospedagens.reservaId))
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId));
}

// Hóspedes que passaram da data de saída e ainda não fizeram check-out.
export async function saidasAtrasadas(ator: Ator, hoje: DataISO = hojeBrasil()) {
  exigirPermissao(ator, "hospedagens.ver");
  return hospedagensAbertasComDados()
    .where(and(isNull(hospedagens.checkoutEm), lt(reservas.saida, hoje)))
    .orderBy(asc(reservas.saida));
}

// Hóspedes com saída prevista para a data.
export async function saidasDe(ator: Ator, data: DataISO) {
  exigirPermissao(ator, "hospedagens.ver");
  return hospedagensAbertasComDados()
    .where(and(isNull(hospedagens.checkoutEm), eq(reservas.saida, data)))
    .orderBy(asc(quartos.numero));
}

// Reservas com entrada prevista para a data e ainda sem check-in.
export async function chegadasDe(ator: Ator, data: DataISO) {
  exigirPermissao(ator, "reservas.ver");
  return db
    .select({
      reservaId: reservas.id,
      quarto: quartos.numero,
      hospede: hospedes.nome,
      situacao: reservas.situacao,
      saida: reservas.saida,
    })
    .from(reservas)
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(and(inArray(reservas.situacao, ["pendente", "confirmada"]), eq(reservas.entrada, data)))
    .orderBy(asc(quartos.numero));
}

export const HOSPEDAGENS_POR_PAGINA = 50;

// Lista hospedagens, só as abertas ou todas, com busca por hóspede ou quarto.
export async function listarHospedagens(
  ator: Ator,
  filtro: { ativas?: boolean; termo?: string; pagina: number },
) {
  exigirPermissao(ator, "hospedagens.ver");
  const termo = filtro.termo?.trim();
  const padrao = termo
    ? `%${termo.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    : undefined;
  const onde = and(
    filtro.ativas ? isNull(hospedagens.checkoutEm) : undefined,
    padrao ? or(sql`unaccent(${hospedes.nome}) ilike ${padrao}`, ilike(quartos.numero, padrao)) : undefined,
  );
  const base = () =>
    db
      .select({
        hospedagemId: hospedagens.id,
        reservaId: reservas.id,
        quarto: quartos.numero,
        hospede: hospedes.nome,
        entrada: reservas.entrada,
        saida: reservas.saida,
        checkinEm: hospedagens.checkinEm,
        checkoutEm: hospedagens.checkoutEm,
      })
      .from(hospedagens)
      .innerJoin(reservas, eq(reservas.id, hospedagens.reservaId))
      .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
      .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
      .where(onde);
  const [{ total }] = await db
    .select({ total: count() })
    .from(hospedagens)
    .innerJoin(reservas, eq(reservas.id, hospedagens.reservaId))
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(onde);
  const pagina = Math.max(1, Math.floor(filtro.pagina));
  const itens = await base()
    .orderBy(desc(hospedagens.checkinEm), asc(hospedagens.id))
    .limit(HOSPEDAGENS_POR_PAGINA)
    .offset((pagina - 1) * HOSPEDAGENS_POR_PAGINA);
  return { itens, total };
}

// Acompanhantes das hospedagens dessas reservas, com o id da reserva. Usado pela exportação da LGPD.
export function acompanhantesDasReservas(tx: Db, reservaIds: string[]) {
  return tx
    .select({
      reservaId: hospedagens.reservaId,
      nome: hospedagemAcompanhantes.nome,
      documento: hospedagemAcompanhantes.documento,
      nascimento: hospedagemAcompanhantes.nascimento,
    })
    .from(hospedagemAcompanhantes)
    .innerJoin(hospedagens, eq(hospedagens.id, hospedagemAcompanhantes.hospedagemId))
    .where(inArray(hospedagens.reservaId, reservaIds));
}

// Apaga nome, documento e nascimento dos acompanhantes dessas reservas. Usado pela LGPD.
export async function anonimizarAcompanhantes(tx: Db, reservaIds: string[]): Promise<void> {
  if (reservaIds.length === 0) return;
  const ids = tx.select({ id: hospedagens.id }).from(hospedagens).where(inArray(hospedagens.reservaId, reservaIds));
  await tx
    .update(hospedagemAcompanhantes)
    .set({ nome: "Acompanhante anonimizado", documento: null, nascimento: null })
    .where(inArray(hospedagemAcompanhantes.hospedagemId, ids));
}
