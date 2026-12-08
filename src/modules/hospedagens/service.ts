// O que é: check-in, check-out e o painel de quartos.
// Onde é usado: telas de reservas, quartos e hospedagens.
// Consultas de tela leem as tabelas de reservas, hóspedes e quartos só para mostrar dados (sem alterar).

import { z } from "zod";
import { normalizarBusca } from "@/lib/busca";
import { db, type Db, type DocDe } from "@/lib/db";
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
import { marcarEmLimpeza, ordemDeQuarto } from "@/modules/quartos/service";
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
export type Hospedagem = DocDe<typeof hospedagens> & {
  acompanhantes: DocDe<typeof hospedagemAcompanhantes>[];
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
  return tx.transacao(async (t) => {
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
    const hospedagem = await t.colecao(hospedagens).inserir({ reservaId: reserva.id, checkinPor: ator.usuarioId });
    const acompanhantes = [];
    for (const a of dados.acompanhantes)
      acompanhantes.push(await t.colecao(hospedagemAcompanhantes).inserir({ hospedagemId: hospedagem.id, ...a }));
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
  return db.transacao(async (tx) => {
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
  const hospedagem = await tx.colecao(hospedagens).buscar((h) => h.reservaId === reservaId);
  if (!hospedagem) return null;
  const acompanhantes = await tx.colecao(hospedagemAcompanhantes).listar((a) => a.hospedagemId === hospedagem.id);
  return { ...hospedagem, acompanhantes };
}

// Hospedagens ainda abertas (sem check-out).
export function hospedagensAbertas(tx: Db) {
  return tx.colecao(hospedagens).listar((h) => h.checkoutEm === null);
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
  await tx.transacao(async (t) => {
    const hospedagem = await t.colecao(hospedagens).buscar(entrada.hospedagemId);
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
    await t.colecao(hospedagens).atualizar(hospedagem.id, { checkoutEm: new Date(), checkoutPor: ator.usuarioId });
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
  const nomeCategoria = new Map((await db.colecao(categorias).listar()).map((c) => [c.id, c.nome]));
  const lista = (await db.colecao(quartos).listar((q) => q.ativo && nomeCategoria.has(q.categoriaId)))
    .sort(ordemDeQuarto)
    .map((q) => ({ quartoId: q.id, numero: q.numero, categoria: nomeCategoria.get(q.categoriaId)!, situacao: q.situacao }));
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const abertas = new Map(
    (await db.colecao(hospedagens).listar((h) => h.checkoutEm === null)).map((h) => [h.reservaId, h.id]),
  );
  const ocupados = (
    await db
      .colecao(reservas)
      .listar((r) => r.situacao === "em_hospedagem" && abertas.has(r.id) && nomes.has(r.titularId))
  ).map((r) => ({
    quartoId: r.quartoId,
    reservaId: r.id,
    hospedagemId: abertas.get(r.id)!,
    hospede: nomes.get(r.titularId)!,
    saida: r.saida,
  }));
  const chegadas = (
    await db
      .colecao(reservas)
      .listar(
        (r) =>
          (r.situacao === "pendente" || r.situacao === "confirmada") &&
          r.entrada <= hoje &&
          r.saida > hoje &&
          nomes.has(r.titularId),
      )
  ).map((r) => ({ quartoId: r.quartoId, reservaId: r.id, hospede: nomes.get(r.titularId)!, saida: r.saida }));
  const bloqueios = await db
    .colecao(alocacoes)
    .listar((a) => a.tipo === "bloqueio" && a.ativa && a.entrada <= hoje && a.saida > hoje);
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

// Hospedagens com reserva, hóspede e quarto (as que não têm os três ficam de fora, como num inner join).
async function hospedagensComDados(filtro: (h: DocDe<typeof hospedagens>) => boolean) {
  const porReserva = new Map((await db.colecao(reservas).listar()).map((r) => [r.id, r]));
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const numeros = new Map((await db.colecao(quartos).listar()).map((q) => [q.id, q.numero]));
  return (await db.colecao(hospedagens).listar(filtro)).flatMap((h) => {
    const r = porReserva.get(h.reservaId);
    if (!r || !nomes.has(r.titularId) || !numeros.has(r.quartoId)) return [];
    return [
      {
        hospedagemId: h.id,
        reservaId: r.id,
        quarto: numeros.get(r.quartoId)!,
        hospede: nomes.get(r.titularId)!,
        entrada: r.entrada,
        saida: r.saida,
        checkinEm: h.checkinEm,
        checkoutEm: h.checkoutEm,
      },
    ];
  });
}

const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// As listas de saídas mostram só estes campos (sem as datas de check-in e check-out).
const resumo = (x: Awaited<ReturnType<typeof hospedagensComDados>>[number]) => ({
  hospedagemId: x.hospedagemId,
  reservaId: x.reservaId,
  quarto: x.quarto,
  hospede: x.hospede,
  entrada: x.entrada,
  saida: x.saida,
});

// Hóspedes que passaram da data de saída e ainda não fizeram check-out.
export async function saidasAtrasadas(ator: Ator, hoje: DataISO = hojeBrasil()) {
  exigirPermissao(ator, "hospedagens.ver");
  return (await hospedagensComDados((h) => h.checkoutEm === null))
    .filter((x) => x.saida < hoje)
    .sort((a, b) => porTexto(a.saida, b.saida))
    .map(resumo);
}

// Hóspedes com saída prevista para a data.
export async function saidasDe(ator: Ator, data: DataISO) {
  exigirPermissao(ator, "hospedagens.ver");
  return (await hospedagensComDados((h) => h.checkoutEm === null))
    .filter((x) => x.saida === data)
    .sort((a, b) => porTexto(a.quarto, b.quarto))
    .map(resumo);
}

// Reservas com entrada prevista para a data e ainda sem check-in.
export async function chegadasDe(ator: Ator, data: DataISO) {
  exigirPermissao(ator, "reservas.ver");
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const numeros = new Map((await db.colecao(quartos).listar()).map((q) => [q.id, q.numero]));
  return (
    await db
      .colecao(reservas)
      .listar(
        (r) =>
          (r.situacao === "pendente" || r.situacao === "confirmada") &&
          r.entrada === data &&
          nomes.has(r.titularId) &&
          numeros.has(r.quartoId),
      )
  )
    .map((r) => ({
      reservaId: r.id,
      quarto: numeros.get(r.quartoId)!,
      hospede: nomes.get(r.titularId)!,
      situacao: r.situacao,
      saida: r.saida,
    }))
    .sort((a, b) => porTexto(a.quarto, b.quarto));
}

export const HOSPEDAGENS_POR_PAGINA = 50;

// Lista hospedagens, só as abertas ou todas, com busca por hóspede ou quarto (sem acento e sem maiúsculas).
export async function listarHospedagens(
  ator: Ator,
  filtro: { ativas?: boolean; termo?: string; pagina: number },
) {
  exigirPermissao(ator, "hospedagens.ver");
  const termo = filtro.termo?.trim();
  const padrao = termo ? normalizarBusca(termo) : undefined;
  const todas = (await hospedagensComDados((h) => !filtro.ativas || h.checkoutEm === null))
    .filter(
      (x) => !padrao || normalizarBusca(x.hospede).includes(padrao) || normalizarBusca(x.quarto).includes(padrao),
    )
    .sort((a, b) => b.checkinEm.getTime() - a.checkinEm.getTime() || porTexto(a.hospedagemId, b.hospedagemId));
  const pagina = Math.max(1, Math.floor(filtro.pagina));
  const itens = todas.slice((pagina - 1) * HOSPEDAGENS_POR_PAGINA, pagina * HOSPEDAGENS_POR_PAGINA);
  return { itens, total: todas.length };
}

// Acompanhantes das hospedagens dessas reservas, com o id da reserva. Usado pela exportação da LGPD.
export async function acompanhantesDasReservas(tx: Db, reservaIds: string[]) {
  const ids = new Set(reservaIds);
  const reservaDe = new Map(
    (await tx.colecao(hospedagens).listar((h) => ids.has(h.reservaId))).map((h) => [h.id, h.reservaId]),
  );
  return (await tx.colecao(hospedagemAcompanhantes).listar((a) => reservaDe.has(a.hospedagemId))).map((a) => ({
    reservaId: reservaDe.get(a.hospedagemId)!,
    nome: a.nome,
    documento: a.documento,
    nascimento: a.nascimento,
  }));
}

// Apaga nome, documento e nascimento dos acompanhantes dessas reservas. Usado pela LGPD.
export async function anonimizarAcompanhantes(tx: Db, reservaIds: string[]): Promise<void> {
  if (reservaIds.length === 0) return;
  const reservasAlvo = new Set(reservaIds);
  const ids = new Set(
    (await tx.colecao(hospedagens).listar((h) => reservasAlvo.has(h.reservaId))).map((h) => h.id),
  );
  await tx
    .colecao(hospedagemAcompanhantes)
    .atualizar((a) => ids.has(a.hospedagemId), { nome: "Acompanhante anonimizado", documento: null, nascimento: null });
}
