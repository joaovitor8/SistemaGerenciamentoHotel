// O que é: criação, consulta, alteração e cancelamento de reservas, e bloqueios de manutenção.
// Onde é usado: telas de mapa e reservas, hospedagens/service.ts e, depois, cobrança e QR Code.
// Consultas de tela leem as tabelas de hóspedes e quartos só para mostrar nomes (sem alterar).

import { and, asc, count, desc, eq, gt, gte, ilike, inArray, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { adicionarDias, ehDataValida, formatarData, hojeBrasil, noitesEntre, type DataISO } from "@/lib/datas";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { hospedes } from "@/modules/hospedes/schema";
import { obterNomeHospede } from "@/modules/hospedes/service";
import { categorias, quartos } from "@/modules/quartos/schema";
import { marcarEmLimpeza, obterCategoria, obterQuarto, VALOR_MAXIMO } from "@/modules/quartos/service";
import { calcularNoites } from "@/modules/tarifas/service";
import { alocar, desativarAlocacao, moverAlocacao, obterAlocacao } from "./alocacoes";
import { transicaoValida, type SituacaoReserva } from "./rules";
import { alocacoes, reservaNoites, reservas } from "./schema";

export const RESERVAS_POR_PAGINA = 50;
const MAXIMO_NOITES = 365;

export type Reserva = typeof reservas.$inferSelect;

const data = (mensagem: string) => z.string().refine(ehDataValida, mensagem);

const esquemaReserva = z
  .object({
    titularId: z.string().min(1, "Selecione o hóspede."),
    quartoId: z.string().min(1, "Selecione o quarto."),
    entrada: data("Informe a data de entrada."),
    saida: data("Informe a data de saída."),
    numeroHospedes: z
      .number("Informe o número de hóspedes.")
      .int("Informe um número inteiro.")
      .min(1, "Informe ao menos 1 hóspede."),
    situacao: z.enum(["pendente", "confirmada"], "Escolha a situação."),
    observacoes: z
      .string()
      .trim()
      .max(2000, "Use até 2.000 caracteres.")
      .optional()
      .transform((v) => v || null),
  })
  .refine((r) => r.saida > r.entrada, {
    message: "A saída precisa ser depois da entrada.",
    path: ["saida"],
  })
  .refine((r) => noitesEntre(r.entrada, r.saida).length <= MAXIMO_NOITES, {
    message: `Uma reserva pode ter até ${MAXIMO_NOITES} noites.`,
    path: ["saida"],
  });

// Lança SITUACAO_INVALIDA se a reserva não puder ir para a nova situação.
export function exigirTransicao(atual: SituacaoReserva, nova: SituacaoReserva): void {
  if (!transicaoValida(atual, nova))
    throw new ErroNegocio("SITUACAO_INVALIDA", "Esta ação não vale para a situação atual da reserva.");
}

// Confere se o quarto está ativo e cabe o número de pessoas. Devolve quarto e categoria.
export async function exigirQuartoParaHospedes(tx: Db, quartoId: string, numeroHospedes: number) {
  const quarto = await obterQuarto(tx, quartoId);
  if (!quarto.ativo)
    throw new ErroNegocio("QUARTO_INATIVO", `O quarto ${quarto.numero} está desativado.`);
  const categoria = await obterCategoria(tx, quarto.categoriaId);
  if (!categoria.ativa)
    throw new ErroNegocio(
      "CATEGORIA_INATIVA",
      `O quarto ${quarto.numero} é da categoria ${categoria.nome}, que está desativada.`,
    );
  if (numeroHospedes > categoria.capacidade)
    throw new ErroNegocio(
      "CAPACIDADE_EXCEDIDA",
      `O quarto ${quarto.numero} (${categoria.nome}) recebe até ${categoria.capacidade} pessoas.`,
    );
  return { quarto, categoria };
}

// Lança QUARTO_OCUPADO se outro hóspede ainda está no quarto (por exemplo, com saída atrasada).
export async function exigirQuartoDesocupado(tx: Db, quartoId: string, numero: string, reservaId: string) {
  const [outra] = await tx
    .select({ id: reservas.id, saida: reservas.saida })
    .from(reservas)
    .where(and(eq(reservas.quartoId, quartoId), eq(reservas.situacao, "em_hospedagem"), ne(reservas.id, reservaId)));
  if (outra)
    throw new ErroNegocio(
      "QUARTO_OCUPADO",
      `O quarto ${numero} ainda tem hóspede, com saída prevista para ${formatarData(outra.saida)}. Faça o check-out antes.`,
      `/reservas/${outra.id}`,
    );
}

// Cria a reserva: grava o valor de cada noite e ocupa o quarto no período.
export async function criarReserva(
  ator: Ator,
  entrada: {
    titularId: string;
    quartoId: string;
    entrada: DataISO;
    saida: DataISO;
    numeroHospedes: number;
    situacao: "pendente" | "confirmada";
    observacoes?: string;
  },
  tx: Db = db,
): Promise<Reserva> {
  exigirPermissao(ator, "reservas.criar");
  const dados = validar(esquemaReserva, entrada);
  if (dados.entrada < hojeBrasil())
    throw new ErroNegocio("ENTRADA_NO_PASSADO", "A entrada não pode ser antes de hoje.");
  return tx.transaction(async (t) => {
    await obterNomeHospede(t, dados.titularId);
    const { categoria } = await exigirQuartoParaHospedes(t, dados.quartoId, dados.numeroHospedes);
    const noites = await calcularNoites(t, categoria.id, dados.entrada, dados.saida);
    const alocacao = await alocar(t, {
      quartoId: dados.quartoId,
      entrada: dados.entrada,
      saida: dados.saida,
      tipo: "reserva",
    });
    const [reserva] = await t
      .insert(reservas)
      .values({ ...dados, alocacaoId: alocacao.id })
      .returning();
    await t.insert(reservaNoites).values(noites.map((n) => ({ reservaId: reserva.id, ...n })));
    return reserva;
  });
}

// Busca a linha da reserva sem checar permissão, ou lança ErroNaoEncontrado.
export async function obterReservaInterna(tx: Db, id: string): Promise<Reserva> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Reserva");
  const [reserva] = await tx.select().from(reservas).where(eq(reservas.id, id));
  if (!reserva) throw new ErroNaoEncontrado("Reserva");
  return reserva;
}

// Lista o valor de cada noite da reserva, em ordem de data.
export async function obterNoites(tx: Db, reservaId: string): Promise<{ data: DataISO; valor: number }[]> {
  return tx
    .select({ data: reservaNoites.data, valor: reservaNoites.valor })
    .from(reservaNoites)
    .where(eq(reservaNoites.reservaId, reservaId))
    .orderBy(asc(reservaNoites.data));
}

// Passa uma reserva pendente para confirmada.
export async function confirmarReserva(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "reservas.editar");
  await db.transaction(async (tx) => {
    await travarReserva(tx, id);
    const reserva = await obterReservaInterna(tx, id);
    exigirTransicao(reserva.situacao, "confirmada");
    await tx.update(reservas).set({ situacao: "confirmada" }).where(eq(reservas.id, id));
  });
}

// Busca a reserva com titular, quarto, noites e total das diárias.
export async function obterReserva(ator: Ator, id: string, tx: Db = db) {
  exigirPermissao(ator, "reservas.ver");
  const reserva = await obterReservaInterna(tx, id);
  const [titular] = await tx
    .select({ id: hospedes.id, nome: hospedes.nome })
    .from(hospedes)
    .where(eq(hospedes.id, reserva.titularId));
  const [quarto] = await tx
    .select({ id: quartos.id, numero: quartos.numero, categoria: categorias.nome, capacidade: categorias.capacidade })
    .from(quartos)
    .innerJoin(categorias, eq(categorias.id, quartos.categoriaId))
    .where(eq(quartos.id, reserva.quartoId));
  const noites = await obterNoites(tx, id);
  return {
    ...reserva,
    titular,
    quarto,
    noites,
    total: noites.reduce((soma, n) => soma + n.valor, 0),
  };
}

export type ReservaDetalhada = Awaited<ReturnType<typeof obterReserva>>;

// Lista reservas com filtros de situação, período e busca por titular ou quarto.
export async function listarReservas(
  ator: Ator,
  filtro: { situacao?: SituacaoReserva; de?: DataISO; ate?: DataISO; termo?: string; pagina: number },
) {
  exigirPermissao(ator, "reservas.ver");
  const termo = filtro.termo?.trim();
  const padrao = termo
    ? `%${termo.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    : undefined;
  const onde = and(
    filtro.situacao ? eq(reservas.situacao, filtro.situacao) : undefined,
    filtro.de ? gte(reservas.saida, filtro.de) : undefined,
    filtro.ate ? lt(reservas.entrada, filtro.ate) : undefined,
    padrao ? or(sql`unaccent(${hospedes.nome}) ilike ${padrao}`, ilike(quartos.numero, padrao)) : undefined,
  );
  const consulta = () =>
    db
      .select({
        id: reservas.id,
        entrada: reservas.entrada,
        saida: reservas.saida,
        situacao: reservas.situacao,
        numeroHospedes: reservas.numeroHospedes,
        titular: hospedes.nome,
        quarto: quartos.numero,
      })
      .from(reservas)
      .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
      .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
      .where(onde);
  const [{ total }] = await db
    .select({ total: count() })
    .from(reservas)
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(onde);
  const pagina = Math.max(1, Math.floor(filtro.pagina));
  const itens = await consulta()
    .orderBy(desc(reservas.entrada), asc(reservas.id))
    .limit(RESERVAS_POR_PAGINA)
    .offset((pagina - 1) * RESERVAS_POR_PAGINA);
  return { itens, total };
}

export type BlocoMapa = {
  alocacaoId: string;
  tipo: "reserva" | "bloqueio";
  entrada: DataISO;
  saida: DataISO;
  reservaId: string | null;
  situacao: SituacaoReserva | null;
  titular: string | null;
  motivo: string | null;
};

export type LinhaMapa = { quartoId: string; numero: string; categoria: string; blocos: BlocoMapa[] };

// Monta o mapa: cada quarto ativo com as reservas e bloqueios que tocam o período.
export async function mapaReservas(
  ator: Ator,
  inicio: DataISO,
  fim: DataISO,
): Promise<{ quartos: LinhaMapa[] }> {
  exigirPermissao(ator, "reservas.ver");
  const linhas = await db
    .select({ quartoId: quartos.id, numero: quartos.numero, categoria: categorias.nome })
    .from(quartos)
    .innerJoin(categorias, eq(categorias.id, quartos.categoriaId))
    .where(eq(quartos.ativo, true))
    .orderBy(sql`length(${quartos.numero})`, asc(quartos.numero));
  const ids = linhas.map((l) => l.quartoId);
  const blocos = ids.length
    ? await db
        .select({
          quartoId: alocacoes.quartoId,
          alocacaoId: alocacoes.id,
          tipo: alocacoes.tipo,
          entrada: alocacoes.entrada,
          saida: alocacoes.saida,
          motivo: alocacoes.motivo,
          reservaId: reservas.id,
          situacao: reservas.situacao,
          titular: hospedes.nome,
        })
        .from(alocacoes)
        .leftJoin(reservas, eq(reservas.alocacaoId, alocacoes.id))
        .leftJoin(hospedes, eq(hospedes.id, reservas.titularId))
        .where(
          and(
            inArray(alocacoes.quartoId, ids),
            eq(alocacoes.ativa, true),
            lt(alocacoes.entrada, fim),
            sql`${alocacoes.saida} > ${inicio}::date`,
          ),
        )
        .orderBy(asc(alocacoes.entrada))
    : [];
  return {
    quartos: linhas.map((l) => ({
      ...l,
      blocos: blocos
        .filter((b) => b.quartoId === l.quartoId)
        .map((b) => ({
          alocacaoId: b.alocacaoId,
          tipo: b.tipo,
          entrada: b.entrada,
          saida: b.saida,
          reservaId: b.reservaId,
          situacao: b.situacao,
          titular: b.titular,
          motivo: b.motivo,
        })),
    })),
  };
}

// Trava a linha da reserva até o fim da transação, para duas ações não colidirem.
export async function travarReserva(tx: Db, id: string): Promise<void> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Reserva");
  const linhas = await tx.select({ id: reservas.id }).from(reservas).where(eq(reservas.id, id)).for("update");
  if (linhas.length === 0) throw new ErroNaoEncontrado("Reserva");
}

const ALTERAVEIS: SituacaoReserva[] = ["pendente", "confirmada", "em_hospedagem"];

// Lança SITUACAO_INVALIDA se a reserva já terminou ou foi cancelada.
function exigirAlteravel(reserva: Reserva): void {
  if (!ALTERAVEIS.includes(reserva.situacao))
    throw new ErroNegocio("SITUACAO_INVALIDA", "Esta reserva já foi encerrada e não pode ser alterada.");
}

const motivo = z.string().trim().min(1, "Informe o motivo.").max(500, "Use até 500 caracteres.");

// Acerta as noites gravadas para o novo período: mantém as que ficam, calcula as novas e apaga as que saem.
async function ajustarNoitesAoPeriodo(tx: Db, reserva: Reserva, entrada: DataISO, saida: DataISO) {
  await tx
    .delete(reservaNoites)
    .where(
      and(
        eq(reservaNoites.reservaId, reserva.id),
        or(lt(reservaNoites.data, entrada), gte(reservaNoites.data, saida)),
      ),
    );
  const existentes = new Set((await obterNoites(tx, reserva.id)).map((n) => n.data));
  const faltando = noitesEntre(entrada, saida).filter((d) => !existentes.has(d));
  if (faltando.length === 0) return;
  const quarto = await obterQuarto(tx, reserva.quartoId);
  const calculadas = await calcularNoites(tx, quarto.categoriaId, entrada, saida);
  await tx
    .insert(reservaNoites)
    .values(calculadas.filter((n) => faltando.includes(n.data)).map((n) => ({ reservaId: reserva.id, ...n })));
}

// Muda as datas. Com o hóspede no quarto, só a saída muda (prorrogar).
export async function alterarDatas(
  ator: Ator,
  entrada: { reservaId: string; entrada: DataISO; saida: DataISO },
  tx: Db = db,
): Promise<void> {
  exigirPermissao(ator, "reservas.editar");
  const dados = validar(
    z
      .object({
        reservaId: z.string(),
        entrada: data("Informe a data de entrada."),
        saida: data("Informe a data de saída."),
      })
      .refine((r) => r.saida > r.entrada, { message: "A saída precisa ser depois da entrada.", path: ["saida"] })
      .refine((r) => noitesEntre(r.entrada, r.saida).length <= MAXIMO_NOITES, {
        message: `Uma reserva pode ter até ${MAXIMO_NOITES} noites.`,
        path: ["saida"],
      }),
    entrada,
  );
  await tx.transaction(async (t) => {
    await travarReserva(t, dados.reservaId);
    const reserva = await obterReservaInterna(t, dados.reservaId);
    exigirAlteravel(reserva);
    const hoje = hojeBrasil();
    if (reserva.situacao === "em_hospedagem") {
      if (dados.entrada !== reserva.entrada)
        throw new ErroNegocio("ENTRADA_FIXA", "Com o hóspede no quarto, só a saída pode mudar.");
      if (dados.saida < hoje)
        throw new ErroNegocio(
          "SAIDA_NO_PASSADO",
          "A saída não pode ser antes de hoje. Para encerrar a estadia, faça o check-out.",
        );
    } else if (dados.entrada !== reserva.entrada && dados.entrada < hoje) {
      throw new ErroNegocio("ENTRADA_NO_PASSADO", "A entrada não pode ser antes de hoje.");
    }
    const alocacao = await obterAlocacao(t, reserva.alocacaoId);
    const inicioAlocacao = reserva.situacao === "em_hospedagem" ? alocacao.entrada : dados.entrada;
    await moverAlocacao(t, alocacao.id, { quartoId: reserva.quartoId, entrada: inicioAlocacao, saida: dados.saida });
    await ajustarNoitesAoPeriodo(t, reserva, dados.entrada, dados.saida);
    await t
      .update(reservas)
      .set({ entrada: dados.entrada, saida: dados.saida })
      .where(eq(reservas.id, reserva.id));
  });
}

// Troca o quarto mantendo os valores. Com o hóspede no quarto, o antigo vai para limpeza.
export async function trocarQuarto(
  ator: Ator,
  entrada: { reservaId: string; quartoId: string },
  tx: Db = db,
): Promise<void> {
  exigirPermissao(ator, "reservas.editar");
  await tx.transaction(async (t) => {
    await travarReserva(t, entrada.reservaId);
    const reserva = await obterReservaInterna(t, entrada.reservaId);
    exigirAlteravel(reserva);
    if (reserva.quartoId === entrada.quartoId) return;
    const { quarto: novo } = await exigirQuartoParaHospedes(t, entrada.quartoId, reserva.numeroHospedes);
    const alocacao = await obterAlocacao(t, reserva.alocacaoId);
    const hospedado = reserva.situacao === "em_hospedagem";
    if (hospedado) {
      // O hóspede vai agora para o novo quarto: ele precisa estar vazio e limpo, como no check-in.
      await exigirQuartoDesocupado(t, novo.id, novo.numero, reserva.id);
      if (novo.situacao === "limpeza" && !ator.permissoes.has("hospedagens.checkin_quarto_em_limpeza"))
        throw new ErroNegocio(
          "QUARTO_EM_LIMPEZA",
          `O quarto ${novo.numero} ainda está em limpeza. Peça à governança para liberar.`,
        );
    }
    // Com o hóspede no quarto, o novo quarto só precisa estar livre de hoje em diante.
    const inicio = hospedado && hojeBrasil() > alocacao.entrada ? hojeBrasil() : alocacao.entrada;
    if (inicio >= reserva.saida)
      throw new ErroNegocio("SAIDA_NO_PASSADO", "Prorrogue a estadia antes de trocar de quarto.");
    await moverAlocacao(t, alocacao.id, { quartoId: entrada.quartoId, entrada: inicio, saida: reserva.saida });
    if (hospedado) await marcarEmLimpeza(t, reserva.quartoId);
    await t.update(reservas).set({ quartoId: entrada.quartoId }).where(eq(reservas.id, reserva.id));
  });
}

// Muda o valor de uma noite, com motivo. Zero vale como cortesia. Fica na auditoria.
export async function ajustarValorNoite(
  ator: Ator,
  entrada: { reservaId: string; data: DataISO; valor: number; motivo: string },
): Promise<void> {
  exigirPermissao(ator, "reservas.ajustar_valor");
  const dados = validar(
    z.object({
      reservaId: z.string(),
      data: data("Informe a noite."),
      valor: z
        .number("Informe o valor.")
        .int("Informe o valor em centavos.")
        .min(0, "O valor não pode ser negativo.")
        .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
      motivo,
    }),
    entrada,
  );
  await db.transaction(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    exigirAlteravel(await obterReservaInterna(tx, dados.reservaId));
    const [noite] = await tx
      .select()
      .from(reservaNoites)
      .where(and(eq(reservaNoites.reservaId, dados.reservaId), eq(reservaNoites.data, dados.data)));
    if (!noite) throw new ErroNegocio("NOITE_INEXISTENTE", "Esta noite não faz parte da reserva.");
    await tx
      .update(reservaNoites)
      .set({ valor: dados.valor })
      .where(and(eq(reservaNoites.reservaId, dados.reservaId), eq(reservaNoites.data, dados.data)));
    await registrarAuditoria(tx, {
      ator,
      acao: "reserva.ajuste_valor",
      entidade: "reserva",
      entidadeId: dados.reservaId,
      antes: { data: noite.data, valor: noite.valor },
      depois: { data: dados.data, valor: dados.valor, motivo: dados.motivo },
    });
  });
}

// Encerra a reserva sem hospedagem (cancelada ou não compareceu) e libera o quarto.
async function encerrarSemHospedagem(
  tx: Db,
  ator: Ator,
  reserva: Reserva,
  situacao: "cancelada" | "nao_compareceu",
  motivoTexto: string | null,
) {
  exigirTransicao(reserva.situacao, situacao);
  await desativarAlocacao(tx, reserva.alocacaoId);
  await tx
    .update(reservas)
    .set({ situacao, motivoEncerramento: motivoTexto, encerradaEm: new Date() })
    .where(eq(reservas.id, reserva.id));
  await registrarAuditoria(tx, {
    ator,
    acao: situacao === "cancelada" ? "reserva.cancelada" : "reserva.nao_compareceu",
    entidade: "reserva",
    entidadeId: reserva.id,
    depois: motivoTexto ? { motivo: motivoTexto } : undefined,
  });
}

// Cancela a reserva com motivo e libera o quarto.
export async function cancelarReserva(ator: Ator, entrada: { reservaId: string; motivo: string }): Promise<void> {
  exigirPermissao(ator, "reservas.cancelar");
  const dados = validar(z.object({ reservaId: z.string(), motivo }), entrada);
  await db.transaction(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    await encerrarSemHospedagem(tx, ator, await obterReservaInterna(tx, dados.reservaId), "cancelada", dados.motivo);
  });
}

// Marca que o hóspede não veio. Só vale a partir do dia da entrada.
export async function marcarNaoCompareceu(ator: Ator, reservaId: string): Promise<void> {
  exigirPermissao(ator, "reservas.cancelar");
  await db.transaction(async (tx) => {
    await travarReserva(tx, reservaId);
    const reserva = await obterReservaInterna(tx, reservaId);
    if (hojeBrasil() < reserva.entrada)
      throw new ErroNegocio("ANTES_DA_ENTRADA", "Só dá para marcar o não comparecimento a partir do dia da entrada.");
    await encerrarSemHospedagem(tx, ator, reserva, "nao_compareceu", null);
  });
}

// Bloqueia o quarto para manutenção. O último dia (fim) também fica bloqueado.
export async function criarBloqueio(
  ator: Ator,
  entrada: { quartoId: string; inicio: DataISO; fim: DataISO; motivo: string },
): Promise<{ id: string }> {
  exigirPermissao(ator, "quartos.bloquear");
  const dados = validar(
    z
      .object({
        quartoId: z.string().min(1, "Selecione o quarto."),
        inicio: data("Informe o início."),
        fim: data("Informe o fim."),
        motivo,
      })
      .refine((b) => b.fim >= b.inicio, { message: "O fim não pode ser antes do início.", path: ["fim"] }),
    entrada,
  );
  if (dados.inicio < hojeBrasil())
    throw new ErroNegocio("INICIO_NO_PASSADO", "O bloqueio não pode começar antes de hoje.");
  return db.transaction(async (tx) => {
    await obterQuarto(tx, dados.quartoId);
    return alocar(tx, {
      quartoId: dados.quartoId,
      entrada: dados.inicio,
      saida: adicionarDias(dados.fim, 1),
      tipo: "bloqueio",
      motivo: dados.motivo,
    });
  });
}

// Encerra o bloqueio. Se já começou, os dias passados ficam no histórico.
export async function encerrarBloqueio(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "quartos.bloquear");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Bloqueio");
  await db.transaction(async (tx) => {
    const alocacao = await obterAlocacao(tx, id);
    if (!alocacao || alocacao.tipo !== "bloqueio" || !alocacao.ativa) throw new ErroNaoEncontrado("Bloqueio");
    const hoje = hojeBrasil();
    if (alocacao.entrada < hoje && alocacao.saida > hoje)
      await tx.update(alocacoes).set({ saida: hoje }).where(eq(alocacoes.id, id));
    else await desativarAlocacao(tx, id);
  });
}

// Reservas que ainda ocupam um quarto (ou uma categoria) de hoje em diante.
// Usado para impedir desativar quarto ou categoria com reservas pela frente.
export async function alocacoesFuturas(
  tx: Db,
  filtro: { quartoId: string } | { categoriaId: string },
): Promise<{ reservaId: string; entrada: DataISO }[]> {
  return tx
    .select({ reservaId: reservas.id, entrada: reservas.entrada })
    .from(reservas)
    .innerJoin(quartos, eq(quartos.id, reservas.quartoId))
    .where(
      and(
        inArray(reservas.situacao, ALTERAVEIS),
        // Hóspede ainda no quarto conta mesmo depois da saída prevista.
        or(gt(reservas.saida, hojeBrasil()), eq(reservas.situacao, "em_hospedagem")),
        "quartoId" in filtro ? eq(reservas.quartoId, filtro.quartoId) : eq(quartos.categoriaId, filtro.categoriaId),
      ),
    )
    .orderBy(asc(reservas.entrada));
}

// Check-in: a reserva passa a "em hospedagem", com o número de pessoas que de fato chegaram.
// Chamado por hospedagens/service.ts.
export async function marcarEmHospedagem(tx: Db, id: string, numeroHospedes?: number): Promise<void> {
  const reserva = await obterReservaInterna(tx, id);
  exigirTransicao(reserva.situacao, "em_hospedagem");
  await tx
    .update(reservas)
    .set({ situacao: "em_hospedagem", numeroHospedes: numeroHospedes ?? reserva.numeroHospedes })
    .where(eq(reservas.id, id));
}

// Check-out: a reserva passa a "concluída". Chamado por hospedagens/service.ts.
export async function marcarConcluida(tx: Db, id: string): Promise<void> {
  const reserva = await obterReservaInterna(tx, id);
  exigirTransicao(reserva.situacao, "concluida");
  await tx
    .update(reservas)
    .set({ situacao: "concluida", encerradaEm: new Date() })
    .where(eq(reservas.id, id));
}

// Saída antecipada: libera o quarto a partir da nova saída. As noites não usadas saem da conta,
// a menos que a equipe decida mantê-las.
export async function encurtarEstadia(
  tx: Db,
  id: string,
  novaSaida: DataISO,
  manterNoites: boolean,
): Promise<void> {
  const reserva = await obterReservaInterna(tx, id);
  if (novaSaida >= reserva.saida) return;
  const alocacao = await obterAlocacao(tx, reserva.alocacaoId);
  if (novaSaida > alocacao.entrada)
    await moverAlocacao(tx, alocacao.id, { quartoId: alocacao.quartoId, entrada: alocacao.entrada, saida: novaSaida });
  else await desativarAlocacao(tx, alocacao.id);
  await tx.update(reservas).set({ saida: novaSaida }).where(eq(reservas.id, id));
  if (!manterNoites)
    await tx
      .delete(reservaNoites)
      .where(and(eq(reservaNoites.reservaId, id), gte(reservaNoites.data, novaSaida)));
}

// Quando a reserva foi encerrada (check-out, cancelamento ou não comparecimento). Usado pelo QR Code.
export async function encerramentoDaReserva(tx: Db, id: string): Promise<Date | null> {
  return (await obterReservaInterna(tx, id)).encerradaEm;
}

// Bloqueios de manutenção que ainda vão começar, para poderem ser cancelados antes.
export async function bloqueiosFuturos(
  ator: Ator,
): Promise<{ id: string; quartoId: string; inicio: DataISO; fim: DataISO; motivo: string | null }[]> {
  exigirPermissao(ator, "quartos.ver");
  const linhas = await db
    .select()
    .from(alocacoes)
    .where(and(eq(alocacoes.tipo, "bloqueio"), eq(alocacoes.ativa, true), gt(alocacoes.entrada, hojeBrasil())))
    .orderBy(asc(alocacoes.entrada));
  return linhas.map((b) => ({
    id: b.id,
    quartoId: b.quartoId,
    inicio: b.entrada,
    fim: adicionarDias(b.saida, -1),
    motivo: b.motivo,
  }));
}

// Reservas em que a pessoa é titular, da mais antiga para a mais nova. Usado pela LGPD.
export function reservasDoTitular(tx: Db, titularId: string) {
  return tx.select().from(reservas).where(eq(reservas.titularId, titularId)).orderBy(asc(reservas.entrada));
}

// Última saída de cada titular e se ele tem reserva em andamento. Usado pela lista de elegíveis da LGPD.
export function ultimaSaidaPorTitular(tx: Db) {
  return tx
    .select({
      titularId: reservas.titularId,
      saida: sql<DataISO>`max(${reservas.saida})::text`,
      emAndamento: sql<boolean>`bool_or(${reservas.situacao} in ('pendente', 'confirmada', 'em_hospedagem'))`,
    })
    .from(reservas)
    .groupBy(reservas.titularId);
}

// Apaga os textos livres das reservas do titular (observações e motivo do encerramento). Usado pela LGPD.
export async function limparObservacoes(tx: Db, titularId: string): Promise<void> {
  await tx.update(reservas).set({ observacoes: null, motivoEncerramento: null }).where(eq(reservas.titularId, titularId));
}
