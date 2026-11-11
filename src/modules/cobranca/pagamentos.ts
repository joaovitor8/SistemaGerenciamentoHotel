// O que é: pagamentos da conta, estornos e parcelas do cartão.
// Onde é usado: página da reserva (conta), tela de parcelas e comprovantes.

import { and, asc, count, eq, gte, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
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
export type Pagamento = typeof pagamentos.$inferSelect;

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
  return tx.transaction(async (t) => {
    await travarReserva(t, dados.reservaId);
    const [repetido] = await t
      .select()
      .from(pagamentos)
      .where(and(eq(pagamentos.reservaId, dados.reservaId), eq(pagamentos.chaveIdempotencia, dados.chaveIdempotencia)));
    if (repetido) return repetido;
    if (dados.valor > (await resumoDaConta(t, dados.reservaId)).saldo)
      throw new ErroNegocio("VALOR_MAIOR_QUE_SALDO", "O valor é maior que o saldo da conta.");
    const turnoId =
      dados.forma === "dinheiro"
        ? (await registrarMovimento(t, { tipo: "pagamento", valor: dados.valor, autorId: ator.usuarioId })).turnoId
        : ((await turnoAberto(t))?.id ?? null);
    const credito = dados.forma === "cartao_credito";
    const [pagamento] = await t
      .insert(pagamentos)
      .values({
        reservaId: dados.reservaId,
        forma: dados.forma,
        valor: dados.valor,
        autorizacao: dados.autorizacao,
        parcelas: credito ? (dados.parcelas ?? 1) : null,
        taxaBp: credito ? (dados.taxaBp ?? 0) : null,
        turnoId,
        chaveIdempotencia: dados.chaveIdempotencia,
        autorId: ator.usuarioId,
      })
      .returning();
    if (credito)
      await t.insert(parcelas).values(
        gerarParcelas({
          valor: dados.valor,
          quantidade: dados.parcelas ?? 1,
          taxaBp: dados.taxaBp,
          dataPagamento: hojeBrasil(),
        }).map((p) => ({ ...p, pagamentoId: pagamento.id })),
      );
    return pagamento;
  });
}

// Lista parcelas do cartão com o hóspede, para acompanhar o que a operadora vai repassar.
export async function listarParcelas(
  ator: Ator,
  filtro: { situacao?: "pendente" | "recebida" | "cancelada"; de?: DataISO; ate?: DataISO; pagina: number },
) {
  exigirAlgumaPermissao(ator, ["parcelas.baixar", "relatorios.financeiros"]);
  const onde = and(
    filtro.situacao ? eq(parcelas.situacao, filtro.situacao) : undefined,
    filtro.de ? gte(parcelas.prevista, filtro.de) : undefined,
    filtro.ate ? lte(parcelas.prevista, filtro.ate) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(parcelas).where(onde);
  const itens = await db
    .select({
      id: parcelas.id,
      numero: parcelas.numero,
      quantidade: pagamentos.parcelas,
      bruto: parcelas.bruto,
      liquido: parcelas.liquido,
      prevista: parcelas.prevista,
      situacao: parcelas.situacao,
      recebidaEm: parcelas.recebidaEm,
      reservaId: pagamentos.reservaId,
      hospede: hospedes.nome,
    })
    .from(parcelas)
    .innerJoin(pagamentos, eq(pagamentos.id, parcelas.pagamentoId))
    .innerJoin(reservas, eq(reservas.id, pagamentos.reservaId))
    .innerJoin(hospedes, eq(hospedes.id, reservas.titularId))
    .where(onde)
    .orderBy(asc(parcelas.prevista), asc(parcelas.id))
    .limit(PARCELAS_POR_PAGINA)
    .offset((Math.max(1, Math.floor(filtro.pagina)) - 1) * PARCELAS_POR_PAGINA);
  return { itens, total };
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
    .update(parcelas)
    .set({ situacao: "recebida", recebidaEm: dados.recebidaEm })
    .where(and(inArray(parcelas.id, dados.ids), eq(parcelas.situacao, "pendente")))
    .returning({ id: parcelas.id });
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
  return tx.transaction(async (t) => {
    const [original] = await t.select().from(pagamentos).where(eq(pagamentos.id, dados.pagamentoId));
    if (!original) throw new ErroNaoEncontrado("Pagamento");
    await travarReserva(t, original.reservaId);
    const [repetido] = await t
      .select()
      .from(pagamentos)
      .where(and(eq(pagamentos.reservaId, original.reservaId), eq(pagamentos.chaveIdempotencia, dados.chaveIdempotencia)));
    if (repetido) return repetido;
    if (original.estornoDeId || original.valor < 0)
      throw new ErroNegocio("ESTORNO_DE_ESTORNO", "Um estorno não pode ser estornado.");
    const anteriores = await t
      .select({ valor: pagamentos.valor })
      .from(pagamentos)
      .where(eq(pagamentos.estornoDeId, original.id));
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
    const [estorno] = await t
      .insert(pagamentos)
      .values({
        reservaId: original.reservaId,
        forma: original.forma,
        valor: -valor,
        turnoId,
        estornoDeId: original.id,
        motivo: dados.motivo,
        chaveIdempotencia: dados.chaveIdempotencia,
        autorId: ator.usuarioId,
      })
      .returning();
    if (original.forma === "cartao_credito") {
      // Estorno total cancela as pendentes. Parcial (só à vista) reduz a parcela pendente ao que sobrou.
      const sobra = restante - valor;
      const { bruto, liquido } = gerarParcelas({ valor: sobra, quantidade: 1, taxaBp: original.taxaBp ?? 0, dataPagamento: hojeBrasil() })[0];
      await t
        .update(parcelas)
        .set(sobra === 0 ? { situacao: "cancelada" } : { bruto, liquido })
        .where(and(eq(parcelas.pagamentoId, original.id), eq(parcelas.situacao, "pendente")));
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
