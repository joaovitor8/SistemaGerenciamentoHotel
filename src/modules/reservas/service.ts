// O que é: criação, consulta, alteração e cancelamento de reservas, e bloqueios de manutenção.
// Onde é usado: telas de mapa e reservas, hospedagens/service.ts e, depois, cobrança e QR Code.
// Consultas de tela leem as tabelas de hóspedes e quartos só para mostrar nomes (sem alterar).

import { z } from "zod";
import { normalizarBusca } from "@/lib/busca";
import { db, type Db, type DocDe } from "@/lib/db";
import { adicionarDias, ehDataValida, formatarData, hojeBrasil, noitesEntre, type DataISO } from "@/lib/datas";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { hospedes } from "@/modules/hospedes/schema";
import { obterNomeHospede } from "@/modules/hospedes/service";
import { categorias, quartos } from "@/modules/quartos/schema";
import { marcarEmLimpeza, obterCategoria, obterQuarto, ordemDeQuarto, VALOR_MAXIMO } from "@/modules/quartos/service";
import { calcularNoites } from "@/modules/tarifas/service";
import { alocar, desativarAlocacao, moverAlocacao, obterAlocacao } from "./alocacoes";
import { transicaoValida, type SituacaoReserva } from "./rules";
import { alocacoes, reservaNoites, reservas } from "./schema";

export const RESERVAS_POR_PAGINA = 50;
const MAXIMO_NOITES = 365;

export type Reserva = DocDe<typeof reservas>;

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
  const outra = await tx
    .colecao(reservas)
    .buscar((r) => r.quartoId === quartoId && r.situacao === "em_hospedagem" && r.id !== reservaId);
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
  return tx.transacao(async (t) => {
    await obterNomeHospede(t, dados.titularId);
    const { categoria } = await exigirQuartoParaHospedes(t, dados.quartoId, dados.numeroHospedes);
    const noites = await calcularNoites(t, categoria.id, dados.entrada, dados.saida);
    const alocacao = await alocar(t, {
      quartoId: dados.quartoId,
      entrada: dados.entrada,
      saida: dados.saida,
      tipo: "reserva",
    });
    const reserva = await t.colecao(reservas).inserir({ ...dados, alocacaoId: alocacao.id });
    for (const n of noites) await t.colecao(reservaNoites).inserir({ reservaId: reserva.id, ...n });
    return reserva;
  });
}

// Busca a linha da reserva sem checar permissão, ou lança ErroNaoEncontrado.
export async function obterReservaInterna(tx: Db, id: string): Promise<Reserva> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Reserva");
  const reserva = await tx.colecao(reservas).buscar(id);
  if (!reserva) throw new ErroNaoEncontrado("Reserva");
  return reserva;
}

// Lista o valor de cada noite da reserva, em ordem de data.
export async function obterNoites(tx: Db, reservaId: string): Promise<{ data: DataISO; valor: number }[]> {
  return (await tx.colecao(reservaNoites).listar((n) => n.reservaId === reservaId))
    .sort((a, b) => a.data.localeCompare(b.data))
    .map(({ data, valor }) => ({ data, valor }));
}

// Passa uma reserva pendente para confirmada.
export async function confirmarReserva(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "reservas.editar");
  await db.transacao(async (tx) => {
    await travarReserva(tx, id);
    const reserva = await obterReservaInterna(tx, id);
    exigirTransicao(reserva.situacao, "confirmada");
    await tx.colecao(reservas).atualizar(id, { situacao: "confirmada" });
  });
}

// Busca a reserva com titular, quarto, noites e total das diárias.
export async function obterReserva(ator: Ator, id: string, tx: Db = db) {
  exigirPermissao(ator, "reservas.ver");
  const reserva = await obterReservaInterna(tx, id);
  // A reserva sempre aponta para um hóspede e um quarto existentes (não se apagam).
  const h = (await tx.colecao(hospedes).buscar(reserva.titularId))!;
  const titular = { id: h.id, nome: h.nome };
  const q = (await tx.colecao(quartos).buscar(reserva.quartoId))!;
  const c = (await tx.colecao(categorias).buscar(q.categoriaId))!;
  const quarto = { id: q.id, numero: q.numero, categoria: c.nome, capacidade: c.capacidade };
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
  const padrao = termo ? normalizarBusca(termo) : undefined;
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const numeros = new Map((await db.colecao(quartos).listar()).map((q) => [q.id, q.numero]));
  const todas = (
    await db
      .colecao(reservas)
      .listar(
        (r) =>
          nomes.has(r.titularId) &&
          numeros.has(r.quartoId) &&
          (!filtro.situacao || r.situacao === filtro.situacao) &&
          (!filtro.de || r.saida >= filtro.de) &&
          (!filtro.ate || r.entrada < filtro.ate) &&
          (!padrao ||
            normalizarBusca(nomes.get(r.titularId)!).includes(padrao) ||
            normalizarBusca(numeros.get(r.quartoId)!).includes(padrao)),
      )
  ).sort((a, b) => b.entrada.localeCompare(a.entrada) || a.id.localeCompare(b.id));
  const pagina = Math.max(1, Math.floor(filtro.pagina));
  const itens = todas
    .slice((pagina - 1) * RESERVAS_POR_PAGINA, pagina * RESERVAS_POR_PAGINA)
    .map((r) => ({
      id: r.id,
      entrada: r.entrada,
      saida: r.saida,
      situacao: r.situacao,
      numeroHospedes: r.numeroHospedes,
      titular: nomes.get(r.titularId)!,
      quarto: numeros.get(r.quartoId)!,
    }));
  return { itens, total: todas.length };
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
  const nomeCategoria = new Map((await db.colecao(categorias).listar()).map((c) => [c.id, c.nome]));
  const linhas = (await db.colecao(quartos).listar((q) => q.ativo && nomeCategoria.has(q.categoriaId)))
    .sort(ordemDeQuarto)
    .map((q) => ({ quartoId: q.id, numero: q.numero, categoria: nomeCategoria.get(q.categoriaId)! }));
  const ids = new Set(linhas.map((l) => l.quartoId));
  const porAlocacao = new Map((await db.colecao(reservas).listar()).map((r) => [r.alocacaoId, r]));
  const nomes = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const blocos = (
    await db
      .colecao(alocacoes)
      .listar((a) => ids.has(a.quartoId) && a.ativa && a.entrada < fim && a.saida > inicio)
  )
    .sort((a, b) => a.entrada.localeCompare(b.entrada))
    .map((a) => {
      const r = porAlocacao.get(a.id);
      return {
        quartoId: a.quartoId,
        alocacaoId: a.id,
        tipo: a.tipo,
        entrada: a.entrada,
        saida: a.saida,
        motivo: a.motivo,
        reservaId: r?.id ?? null,
        situacao: r?.situacao ?? null,
        titular: (r && nomes.get(r.titularId)) ?? null,
      };
    });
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

// Confere que a reserva existe. Duas ações não colidem porque as transações rodam uma por vez.
export async function travarReserva(tx: Db, id: string): Promise<void> {
  await obterReservaInterna(tx, id);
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
    .colecao(reservaNoites)
    .remover((n) => n.reservaId === reserva.id && (n.data < entrada || n.data >= saida));
  const existentes = new Set((await obterNoites(tx, reserva.id)).map((n) => n.data));
  const faltando = noitesEntre(entrada, saida).filter((d) => !existentes.has(d));
  if (faltando.length === 0) return;
  const quarto = await obterQuarto(tx, reserva.quartoId);
  const calculadas = await calcularNoites(tx, quarto.categoriaId, entrada, saida);
  for (const n of calculadas.filter((c) => faltando.includes(c.data)))
    await tx.colecao(reservaNoites).inserir({ reservaId: reserva.id, ...n });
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
  await tx.transacao(async (t) => {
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
    await t.colecao(reservas).atualizar(reserva.id, { entrada: dados.entrada, saida: dados.saida });
  });
}

// Troca o quarto mantendo os valores. Com o hóspede no quarto, o antigo vai para limpeza.
export async function trocarQuarto(
  ator: Ator,
  entrada: { reservaId: string; quartoId: string },
  tx: Db = db,
): Promise<void> {
  exigirPermissao(ator, "reservas.editar");
  await tx.transacao(async (t) => {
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
    await t.colecao(reservas).atualizar(reserva.id, { quartoId: entrada.quartoId });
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
  await db.transacao(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    exigirAlteravel(await obterReservaInterna(tx, dados.reservaId));
    const daNoite = (n: { reservaId: string; data: string }) => n.reservaId === dados.reservaId && n.data === dados.data;
    const noite = await tx.colecao(reservaNoites).buscar(daNoite);
    if (!noite) throw new ErroNegocio("NOITE_INEXISTENTE", "Esta noite não faz parte da reserva.");
    await tx.colecao(reservaNoites).atualizar(daNoite, { valor: dados.valor });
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
  await tx.colecao(reservas).atualizar(reserva.id, { situacao, motivoEncerramento: motivoTexto, encerradaEm: new Date() });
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
  await db.transacao(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    await encerrarSemHospedagem(tx, ator, await obterReservaInterna(tx, dados.reservaId), "cancelada", dados.motivo);
  });
}

// Marca que o hóspede não veio. Só vale a partir do dia da entrada.
export async function marcarNaoCompareceu(ator: Ator, reservaId: string): Promise<void> {
  exigirPermissao(ator, "reservas.cancelar");
  await db.transacao(async (tx) => {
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
  return db.transacao(async (tx) => {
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
  await db.transacao(async (tx) => {
    const alocacao = await obterAlocacao(tx, id);
    if (!alocacao || alocacao.tipo !== "bloqueio" || !alocacao.ativa) throw new ErroNaoEncontrado("Bloqueio");
    const hoje = hojeBrasil();
    if (alocacao.entrada < hoje && alocacao.saida > hoje)
      await tx.colecao(alocacoes).atualizar(id, { saida: hoje });
    else await desativarAlocacao(tx, id);
  });
}

// Reservas que ainda ocupam um quarto (ou uma categoria) de hoje em diante.
// Usado para impedir desativar quarto ou categoria com reservas pela frente.
export async function alocacoesFuturas(
  tx: Db,
  filtro: { quartoId: string } | { categoriaId: string },
): Promise<{ reservaId: string; entrada: DataISO }[]> {
  const categoriaDoQuarto = new Map((await tx.colecao(quartos).listar()).map((q) => [q.id, q.categoriaId]));
  const hoje = hojeBrasil();
  return (
    await tx
      .colecao(reservas)
      .listar(
        (r) =>
          categoriaDoQuarto.has(r.quartoId) &&
          ALTERAVEIS.includes(r.situacao) &&
          // Hóspede ainda no quarto conta mesmo depois da saída prevista.
          (r.saida > hoje || r.situacao === "em_hospedagem") &&
          ("quartoId" in filtro
            ? r.quartoId === filtro.quartoId
            : categoriaDoQuarto.get(r.quartoId) === filtro.categoriaId),
      )
  )
    .sort((a, b) => a.entrada.localeCompare(b.entrada))
    .map((r) => ({ reservaId: r.id, entrada: r.entrada }));
}

// Check-in: a reserva passa a "em hospedagem", com o número de pessoas que de fato chegaram.
// Chamado por hospedagens/service.ts.
export async function marcarEmHospedagem(tx: Db, id: string, numeroHospedes?: number): Promise<void> {
  const reserva = await obterReservaInterna(tx, id);
  exigirTransicao(reserva.situacao, "em_hospedagem");
  await tx
    .colecao(reservas)
    .atualizar(id, { situacao: "em_hospedagem", numeroHospedes: numeroHospedes ?? reserva.numeroHospedes });
}

// Check-out: a reserva passa a "concluída". Chamado por hospedagens/service.ts.
export async function marcarConcluida(tx: Db, id: string): Promise<void> {
  const reserva = await obterReservaInterna(tx, id);
  exigirTransicao(reserva.situacao, "concluida");
  await tx.colecao(reservas).atualizar(id, { situacao: "concluida", encerradaEm: new Date() });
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
  await tx.colecao(reservas).atualizar(id, { saida: novaSaida });
  if (!manterNoites) await tx.colecao(reservaNoites).remover((n) => n.reservaId === id && n.data >= novaSaida);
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
  const hoje = hojeBrasil();
  const linhas = (await db.colecao(alocacoes).listar((a) => a.tipo === "bloqueio" && a.ativa && a.entrada > hoje)).sort(
    (a, b) => a.entrada.localeCompare(b.entrada),
  );
  return linhas.map((b) => ({
    id: b.id,
    quartoId: b.quartoId,
    inicio: b.entrada,
    fim: adicionarDias(b.saida, -1),
    motivo: b.motivo,
  }));
}

// Reservas em que a pessoa é titular, da mais antiga para a mais nova. Usado pela LGPD.
export async function reservasDoTitular(tx: Db, titularId: string) {
  return (await tx.colecao(reservas).listar((r) => r.titularId === titularId)).sort((a, b) =>
    a.entrada.localeCompare(b.entrada),
  );
}

// Última saída de cada titular e se ele tem reserva em andamento. Usado pela lista de elegíveis da LGPD.
export async function ultimaSaidaPorTitular(tx: Db) {
  const porTitular = new Map<string, { titularId: string; saida: DataISO; emAndamento: boolean }>();
  for (const r of await tx.colecao(reservas).listar()) {
    const atual = porTitular.get(r.titularId) ?? { titularId: r.titularId, saida: r.saida, emAndamento: false };
    if (r.saida > atual.saida) atual.saida = r.saida;
    if (ALTERAVEIS.includes(r.situacao)) atual.emAndamento = true;
    porTitular.set(r.titularId, atual);
  }
  return [...porTitular.values()];
}

// Apaga os textos livres das reservas do titular (observações e motivo do encerramento). Usado pela LGPD.
export async function limparObservacoes(tx: Db, titularId: string): Promise<void> {
  await tx.colecao(reservas).atualizar((r) => r.titularId === titularId, { observacoes: null, motivoEncerramento: null });
}
