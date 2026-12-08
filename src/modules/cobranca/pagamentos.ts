// O que é: pagamentos da conta, estornos e parcelas do cartão.
// Onde é usado: página da reserva (conta), tela de parcelas e comprovantes.

import { z } from "zod";
import { db, type Db, type DocDe } from "@/lib/db";
import { ehDataValida, hojeBrasil, type DataISO } from "@/lib/datas";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirAlgumaPermissao, exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { registrarMovimento, turnoAberto } from "@/modules/caixa/service";
import { hospedes } from "@/modules/hospedes/schema";
import { reservas } from "@/modules/reservas/schema";
import { travarReserva } from "@/modules/reservas/service";
import { gerarParcelas } from "./rules";
import { pagamentos, parcelas } from "./schema";
import { resumoDaConta } from "./service";

export const PARCELAS_POR_PAGINA = 50;
export const FORMAS_PAGAMENTO = ["dinheiro", "pix", "cartao_debito", "cartao_credito"] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number];
export type Pagamento = DocDe<typeof pagamentos>;

const chaveIdempotencia = z.string().min(8, "Atualize a página e tente de novo.").max(100);

// Registra um pagamento. A mesma chave devolve o pagamento já gravado (duplo clique).
export async function registrarPagamento(
  ator: Ator,
  entrada: {
    reservaId: string;
    forma: FormaPagamento;
    valor: number;
    autorizacao?: string;
    parcelas?: number;
    taxaBp?: number;
    chaveIdempotencia: string;
  },
  tx: Db = db,
): Promise<Pagamento> {
  exigirPermissao(ator, "pagamentos.registrar");
  const dados = validar(
    z
      .object({
        reservaId: z.string(),
        forma: z.enum(FORMAS_PAGAMENTO, "Escolha a forma de pagamento."),
        valor: z
          .number("Informe o valor.")
          .int("Informe o valor em centavos.")
          .min(1, "Informe um valor maior que zero.")
          .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
        autorizacao: z.string().trim().max(50, "Use até 50 caracteres.").optional().transform((v) => v || null),
        parcelas: z.number("Informe de 1 a 12 parcelas.").int("Informe de 1 a 12 parcelas.").min(1, "Informe de 1 a 12 parcelas.").max(12, "Informe de 1 a 12 parcelas.").optional(),
        taxaBp: z.number().int().min(0, "A taxa não pode ser negativa.").max(10000, "Informe uma taxa até 100%.").optional(),
        chaveIdempotencia,
      })
      .refine((p) => p.forma === "cartao_credito" || (p.parcelas ?? 1) === 1, {
        message: "Só o crédito pode ser parcelado.",
        path: ["parcelas"],
      })
      .refine((p) => p.valor >= (p.parcelas ?? 1), {
        message: "Cada parcela precisa ter ao menos R$ 0,01.",
        path: ["parcelas"],
      }),
    entrada,
  );
  return tx.transacao(async (t) => {
    await travarReserva(t, dados.reservaId);
    const repetido = await t
      .colecao(pagamentos)
      .buscar((p) => p.reservaId === dados.reservaId && p.chaveIdempotencia === dados.chaveIdempotencia);
    if (repetido) return repetido;
    if (dados.valor > (await resumoDaConta(t, dados.reservaId)).saldo)
      throw new ErroNegocio("VALOR_MAIOR_QUE_SALDO", "O valor é maior que o saldo da conta.");
    const turnoId =
      dados.forma === "dinheiro"
        ? (await registrarMovimento(t, { tipo: "pagamento", valor: dados.valor, autorId: ator.usuarioId })).turnoId
        : ((await turnoAberto(t))?.id ?? null);
    const credito = dados.forma === "cartao_credito";
    const pagamento = await t.colecao(pagamentos).inserir({
      reservaId: dados.reservaId,
      forma: dados.forma,
      valor: dados.valor,
      autorizacao: dados.autorizacao,
      parcelas: credito ? (dados.parcelas ?? 1) : null,
      taxaBp: credito ? (dados.taxaBp ?? 0) : null,
      turnoId,
      chaveIdempotencia: dados.chaveIdempotencia,
      autorId: ator.usuarioId,
    });
    if (credito)
      for (const p of gerarParcelas({
        valor: dados.valor,
        quantidade: dados.parcelas ?? 1,
        taxaBp: dados.taxaBp,
        dataPagamento: hojeBrasil(),
      }))
        await t.colecao(parcelas).inserir({ ...p, pagamentoId: pagamento.id });
    return pagamento;
  });
}

// Lista parcelas do cartão com o hóspede, para acompanhar o que a operadora vai repassar.
export async function listarParcelas(
  ator: Ator,
  filtro: { situacao?: "pendente" | "recebida" | "cancelada"; de?: DataISO; ate?: DataISO; pagina: number },
) {
  exigirAlgumaPermissao(ator, ["parcelas.baixar", "relatorios.financeiros"]);
  const filtradas = await db
    .colecao(parcelas)
    .listar(
      (p) =>
        (!filtro.situacao || p.situacao === filtro.situacao) &&
        (!filtro.de || p.prevista >= filtro.de) &&
        (!filtro.ate || p.prevista <= filtro.ate),
    );
  const pagamentoPorId = new Map((await db.colecao(pagamentos).listar()).map((p) => [p.id, p]));
  const titularDaReserva = new Map((await db.colecao(reservas).listar()).map((r) => [r.id, r.titularId]));
  const nomeHospede = new Map((await db.colecao(hospedes).listar()).map((h) => [h.id, h.nome]));
  const inicio = (Math.max(1, Math.floor(filtro.pagina)) - 1) * PARCELAS_POR_PAGINA;
  const itens = filtradas
    .flatMap((p) => {
      const pagamento = pagamentoPorId.get(p.pagamentoId);
      const hospede = pagamento && nomeHospede.get(titularDaReserva.get(pagamento.reservaId) ?? "");
      return pagamento && hospede !== undefined ? [{ p, pagamento, hospede }] : [];
    })
    .sort((a, b) => a.p.prevista.localeCompare(b.p.prevista) || a.p.id.localeCompare(b.p.id))
    .slice(inicio, inicio + PARCELAS_POR_PAGINA)
    .map(({ p, pagamento, hospede }) => ({
      id: p.id,
      numero: p.numero,
      quantidade: pagamento.parcelas,
      bruto: p.bruto,
      liquido: p.liquido,
      prevista: p.prevista,
      situacao: p.situacao,
      recebidaEm: p.recebidaEm,
      reservaId: pagamento.reservaId,
      hospede,
    }));
  return { itens, total: filtradas.length };
}

// Dá baixa nas parcelas recebidas. Só as pendentes mudam.
export async function baixarParcelas(ator: Ator, entrada: { ids: string[]; recebidaEm: DataISO }): Promise<number> {
  exigirPermissao(ator, "parcelas.baixar");
  const dados = validar(
    z.object({
      ids: z.array(z.uuid()).max(500, "Dê baixa em até 500 parcelas por vez."),
      recebidaEm: z.string().refine(ehDataValida, "Informe a data do recebimento."),
    }),
    entrada,
  );
  if (dados.ids.length === 0) return 0;
  const alteradas = await db
    .colecao(parcelas)
    .atualizar((p) => dados.ids.includes(p.id) && p.situacao === "pendente", {
      situacao: "recebida",
      recebidaEm: dados.recebidaEm,
    });
  return alteradas.length;
}

// Estorna um pagamento, total ou em parte, com motivo. O original fica intacto e o estorno
// vira outra linha com valor negativo. No crédito o estorno é sempre total.
export async function estornarPagamento(
  ator: Ator,
  entrada: { pagamentoId: string; valor?: number; motivo: string; chaveIdempotencia: string },
  tx: Db = db,
): Promise<Pagamento> {
  exigirPermissao(ator, "pagamentos.estornar");
  const dados = validar(
    z.object({
      pagamentoId: z.uuid("Pagamento inválido."),
      valor: z.number().int().min(1, "Informe um valor maior que zero.").optional(),
      motivo: z.string().trim().min(1, "Informe o motivo.").max(500, "Use até 500 caracteres."),
      chaveIdempotencia,
    }),
    entrada,
  );
  return tx.transacao(async (t) => {
    const original = await t.colecao(pagamentos).buscar(dados.pagamentoId);
    if (!original) throw new ErroNaoEncontrado("Pagamento");
    await travarReserva(t, original.reservaId);
    const repetido = await t
      .colecao(pagamentos)
      .buscar((p) => p.reservaId === original.reservaId && p.chaveIdempotencia === dados.chaveIdempotencia);
    if (repetido) return repetido;
    if (original.estornoDeId || original.valor < 0)
      throw new ErroNegocio("ESTORNO_DE_ESTORNO", "Um estorno não pode ser estornado.");
    const anteriores = await t.colecao(pagamentos).listar((p) => p.estornoDeId === original.id);
    const restante = original.valor + anteriores.reduce((s, e) => s + e.valor, 0);
    const valor = dados.valor ?? restante;
    if (valor > restante || restante === 0)
      throw new ErroNegocio("ESTORNO_MAIOR_QUE_PAGO", "O estorno é maior que o valor que ainda pode ser devolvido.");
    if (original.forma === "cartao_credito" && (original.parcelas ?? 1) > 1 && valor !== original.valor)
      throw new ErroNegocio("ESTORNO_PARCIAL_CREDITO", "No crédito parcelado, o estorno é sempre do valor total.");
    const turnoId =
      original.forma === "dinheiro"
        ? (await registrarMovimento(t, { tipo: "estorno", valor: -valor, motivo: dados.motivo, autorId: ator.usuarioId }))
            .turnoId
        : ((await turnoAberto(t))?.id ?? null);
    const estorno = await t.colecao(pagamentos).inserir({
      reservaId: original.reservaId,
      forma: original.forma,
      valor: -valor,
      turnoId,
      estornoDeId: original.id,
      motivo: dados.motivo,
      chaveIdempotencia: dados.chaveIdempotencia,
      autorId: ator.usuarioId,
    });
    if (original.forma === "cartao_credito") {
      // Estorno total cancela as pendentes. Parcial (só à vista) reduz a parcela pendente ao que sobrou.
      const sobra = restante - valor;
      const { bruto, liquido } = gerarParcelas({ valor: sobra, quantidade: 1, taxaBp: original.taxaBp ?? 0, dataPagamento: hojeBrasil() })[0];
      await t
        .colecao(parcelas)
        .atualizar(
          (p) => p.pagamentoId === original.id && p.situacao === "pendente",
          sobra === 0 ? { situacao: "cancelada" } : { bruto, liquido },
        );
    }
    await registrarAuditoria(t, {
      ator,
      acao: "pagamento.estorno",
      entidade: "reserva",
      entidadeId: original.reservaId,
      depois: { pagamentoId: original.id, forma: original.forma, valor, motivo: dados.motivo },
    });
    return estorno;
  });
}
