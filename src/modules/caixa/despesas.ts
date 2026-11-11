// O que é: despesas do hotel e suas categorias.
// Onde é usado: tela de despesas em src/app/(painel)/financeiro/despesas.

import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { ehDataValida, type DataISO } from "@/lib/datas";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, type Ator } from "@/modules/acesso/service";
import { despesaCategorias, despesas } from "./schema";
import { registrarMovimento } from "./service";

export const DESPESAS_POR_PAGINA = 50;
export const FORMAS_DESPESA = ["dinheiro", "pix", "cartao_debito", "cartao_credito", "boleto", "transferencia"] as const;
export type FormaDespesa = (typeof FORMAS_DESPESA)[number];

// Diz se o erro do banco foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23505";
}

// Pagamento em dinheiro do caixa só vale com a forma dinheiro.
const pagamento = z
  .object({
    forma: z.enum(FORMAS_DESPESA, "Escolha a forma de pagamento."),
    doCaixa: z.boolean().default(false),
  })
  .refine((p) => !p.doCaixa || p.forma === "dinheiro", {
    message: "Só pagamentos em dinheiro podem sair do caixa.",
    path: ["doCaixa"],
  });

// Cria ou renomeia uma categoria de despesa.
export async function salvarCategoriaDespesa(ator: Ator, entrada: { id?: string; nome: string }): Promise<{ id: string }> {
  exigirPermissao(ator, "despesas.gerenciar");
  const dados = validar(z.object({ id: z.uuid().optional(), nome: z.string().trim().min(1, "Informe o nome.") }), entrada);
  try {
    if (dados.id) {
      await db.update(despesaCategorias).set({ nome: dados.nome }).where(eq(despesaCategorias.id, dados.id));
      return { id: dados.id };
    }
    const [nova] = await db.insert(despesaCategorias).values({ nome: dados.nome }).returning({ id: despesaCategorias.id });
    return nova;
  } catch (erro) {
    if (ehUnicidade(erro)) throw new ErroNegocio("CATEGORIA_DUPLICADA", "Já existe uma categoria com este nome.");
    throw erro;
  }
}

// Lista as categorias de despesa em ordem alfabética.
export async function listarCategoriasDespesa(ator: Ator) {
  exigirPermissao(ator, "despesas.gerenciar");
  return db.select().from(despesaCategorias).orderBy(asc(despesaCategorias.nome));
}

// Lança no caixa a saída de uma despesa paga em dinheiro da gaveta.
async function pagarDoCaixa(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], ator: Ator, valor: number, descricao: string) {
  return registrarMovimento(tx, { tipo: "despesa", valor: -valor, motivo: descricao, autorId: ator.usuarioId });
}

// Registra uma despesa a pagar ou já paga.
export async function criarDespesa(
  ator: Ator,
  entrada: {
    categoriaId: string;
    descricao: string;
    valor: number;
    data: DataISO;
    situacao: "a_pagar" | "paga";
    forma?: FormaDespesa;
    doCaixa?: boolean;
  },
) {
  exigirPermissao(ator, "despesas.gerenciar");
  const base = validar(
    z.object({
      categoriaId: z.uuid("Escolha a categoria."),
      descricao: z.string().trim().min(1, "Informe a descrição.").max(200, "Use até 200 caracteres."),
      valor: z
        .number("Informe o valor.")
        .int()
        .min(1, "Informe um valor maior que zero.")
        .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
      data: z.string().refine(ehDataValida, "Informe a data."),
      situacao: z.enum(["a_pagar", "paga"]),
    }),
    entrada,
  );
  const pago = base.situacao === "paga" ? validar(pagamento, { forma: entrada.forma, doCaixa: entrada.doCaixa }) : null;
  return db.transaction(async (tx) => {
    const [categoria] = await tx.select().from(despesaCategorias).where(eq(despesaCategorias.id, base.categoriaId));
    if (!categoria) throw new ErroNaoEncontrado("Categoria");
    const turno = pago?.doCaixa ? await pagarDoCaixa(tx, ator, base.valor, base.descricao) : null;
    const [despesa] = await tx
      .insert(despesas)
      .values({
        ...base,
        forma: pago?.forma ?? null,
        doCaixa: pago?.doCaixa ?? false,
        turnoId: turno?.turnoId ?? null,
        pagaEm: pago ? new Date() : null,
        autorId: ator.usuarioId,
      })
      .returning();
    return despesa;
  });
}

// Marca uma despesa como paga. Paga com dinheiro do caixa vira saída do turno aberto.
export async function pagarDespesa(
  ator: Ator,
  entrada: { id: string; forma: FormaDespesa; doCaixa: boolean },
): Promise<void> {
  exigirPermissao(ator, "despesas.gerenciar");
  const pago = validar(pagamento, entrada);
  if (!z.uuid().safeParse(entrada.id).success) throw new ErroNaoEncontrado("Despesa");
  await db.transaction(async (tx) => {
    const [despesa] = await tx.select().from(despesas).where(eq(despesas.id, entrada.id)).for("update");
    if (!despesa) throw new ErroNaoEncontrado("Despesa");
    if (despesa.situacao === "paga") throw new ErroNegocio("DESPESA_JA_PAGA", "Esta despesa já foi paga.");
    const turno = pago.doCaixa ? await pagarDoCaixa(tx, ator, despesa.valor, despesa.descricao) : null;
    await tx
      .update(despesas)
      .set({ situacao: "paga", forma: pago.forma, doCaixa: pago.doCaixa, turnoId: turno?.turnoId ?? null, pagaEm: new Date() })
      .where(eq(despesas.id, despesa.id));
  });
}

// Lista as despesas com filtros de período e situação.
export async function listarDespesas(
  ator: Ator,
  filtro: { de?: DataISO; ate?: DataISO; situacao?: "a_pagar" | "paga"; pagina: number },
) {
  exigirPermissao(ator, "despesas.gerenciar");
  const onde = and(
    filtro.de ? gte(despesas.data, filtro.de) : undefined,
    filtro.ate ? lte(despesas.data, filtro.ate) : undefined,
    filtro.situacao ? eq(despesas.situacao, filtro.situacao) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(despesas).where(onde);
  const itens = await db
    .select({
      id: despesas.id,
      descricao: despesas.descricao,
      valor: despesas.valor,
      data: despesas.data,
      situacao: despesas.situacao,
      forma: despesas.forma,
      doCaixa: despesas.doCaixa,
      categoria: despesaCategorias.nome,
    })
    .from(despesas)
    .innerJoin(despesaCategorias, eq(despesaCategorias.id, despesas.categoriaId))
    .where(onde)
    .orderBy(desc(despesas.data), asc(despesas.id))
    .limit(DESPESAS_POR_PAGINA)
    .offset((Math.max(1, Math.floor(filtro.pagina)) - 1) * DESPESAS_POR_PAGINA);
  return { itens, total };
}
