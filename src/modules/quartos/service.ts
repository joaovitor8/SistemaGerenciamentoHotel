// O que é: cadastro de categorias e quartos e controle de limpeza.
// Onde é usado: telas de categorias e quartos, tarifas/service.ts e, depois, reservas e check-out.

import { randomBytes } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { validar } from "@/lib/validacao";
import { exigirAlgumaPermissao, exigirPermissao, type Ator } from "@/modules/acesso/service";
import { categorias, quartos } from "./schema";

// O limite de valores fica em lib/dinheiro; segue exportado daqui para quem já usa.
export { VALOR_MAXIMO };

export type Categoria = typeof categorias.$inferSelect;
export type Quarto = typeof quartos.$inferSelect;

// Diz se o erro do banco foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23505";
}

// Cria ou edita uma categoria de quarto.
export async function salvarCategoria(
  ator: Ator,
  entrada: { id?: string; nome: string; capacidade: number; valorBase: number; ativa?: boolean },
): Promise<{ id: string }> {
  exigirPermissao(ator, "quartos.configurar");
  const dados = validar(
    z.object({
      id: z.uuid().optional(),
      nome: z.string().trim().min(1, "Informe o nome."),
      capacidade: z
        .number("Informe a capacidade.")
        .int("Informe um número inteiro.")
        .min(1, "A capacidade mínima é 1 pessoa.")
        .max(50, "Informe até 50 pessoas."),
      valorBase: z
        .number("Informe a diária.")
        .int("Informe o valor em centavos.")
        .min(1, "Informe uma diária maior que zero.")
        .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
      ativa: z.boolean().optional(),
    }),
    entrada,
  );
  const { id, ...valores } = dados;
  try {
    if (id) {
      const r = await db
        .update(categorias)
        .set(valores)
        .where(eq(categorias.id, id))
        .returning({ id: categorias.id });
      if (r.length === 0) throw new ErroNaoEncontrado("Categoria");
      return { id };
    }
    const [nova] = await db.insert(categorias).values(valores).returning({ id: categorias.id });
    return nova;
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("CATEGORIA_DUPLICADA", "Já existe uma categoria com este nome.");
    throw erro;
  }
}

// Lista as categorias em ordem alfabética.
export async function listarCategorias(ator: Ator, tx: Db = db): Promise<Categoria[]> {
  exigirAlgumaPermissao(ator, ["quartos.ver", "quartos.configurar", "tarifas.ver", "tarifas.configurar"]);
  return tx.select().from(categorias).orderBy(asc(categorias.nome));
}

// Busca uma categoria pelo id, sem checar permissão. Usado por outros módulos.
export async function obterCategoria(tx: Db, id: string): Promise<Categoria> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Categoria");
  const [categoria] = await tx.select().from(categorias).where(eq(categorias.id, id));
  if (!categoria) throw new ErroNaoEncontrado("Categoria");
  return categoria;
}

// Cria ou edita um quarto. O código do QR é gerado na criação e nunca muda.
export async function salvarQuarto(
  ator: Ator,
  entrada: { id?: string; numero: string; categoriaId: string; ativo?: boolean },
): Promise<{ id: string; codigoQr: string }> {
  exigirPermissao(ator, "quartos.configurar");
  const dados = validar(
    z.object({
      id: z.uuid().optional(),
      numero: z.string().trim().min(1, "Informe o número do quarto."),
      categoriaId: z.string().min(1, "Selecione a categoria."),
      ativo: z.boolean().optional(),
    }),
    entrada,
  );
  await obterCategoria(db, dados.categoriaId);
  const { id, ...valores } = dados;
  try {
    if (id) {
      const [r] = await db
        .update(quartos)
        .set(valores)
        .where(eq(quartos.id, id))
        .returning({ id: quartos.id, codigoQr: quartos.codigoQr });
      if (!r) throw new ErroNaoEncontrado("Quarto");
      return r;
    }
    const [novo] = await db
      .insert(quartos)
      .values({ ...valores, codigoQr: randomBytes(16).toString("hex") })
      .returning({ id: quartos.id, codigoQr: quartos.codigoQr });
    return novo;
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("QUARTO_DUPLICADO", `Já existe o quarto ${dados.numero}.`);
    throw erro;
  }
}

// Lista os quartos em ordem numérica, com o nome da categoria.
export async function listarQuartos(ator: Ator, tx: Db = db) {
  exigirAlgumaPermissao(ator, ["quartos.ver", "quartos.configurar"]);
  return tx
    .select({
      id: quartos.id,
      numero: quartos.numero,
      categoriaId: quartos.categoriaId,
      categoria: categorias.nome,
      capacidade: categorias.capacidade,
      categoriaAtiva: categorias.ativa,
      situacao: quartos.situacao,
      codigoQr: quartos.codigoQr,
      ativo: quartos.ativo,
    })
    .from(quartos)
    .innerJoin(categorias, eq(categorias.id, quartos.categoriaId))
    .orderBy(sql`length(${quartos.numero})`, asc(quartos.numero));
}

// Busca um quarto pelo id, sem checar permissão. Usado por outros módulos.
export async function obterQuarto(tx: Db, id: string): Promise<Quarto> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Quarto");
  const [quarto] = await tx.select().from(quartos).where(eq(quartos.id, id));
  if (!quarto) throw new ErroNaoEncontrado("Quarto");
  return quarto;
}

// Busca o quarto pelo código impresso no QR da porta.
export async function obterQuartoPorCodigo(ator: Ator, codigoQr: string): Promise<Quarto> {
  exigirPermissao(ator, "quartos.ver");
  const [quarto] = await db.select().from(quartos).where(eq(quartos.codigoQr, codigoQr));
  if (!quarto) throw new ErroNaoEncontrado("Quarto");
  return quarto;
}

// Coloca o quarto em limpeza. Chamado pelo check-out, dentro da mesma transação.
export async function marcarEmLimpeza(tx: Db, quartoId: string): Promise<void> {
  await obterQuarto(tx, quartoId);
  await tx.update(quartos).set({ situacao: "limpeza" }).where(eq(quartos.id, quartoId));
}

// A governança libera o quarto depois da limpeza.
export async function marcarLimpo(ator: Ator, quartoId: string): Promise<void> {
  exigirPermissao(ator, "quartos.alterar_limpeza");
  await obterQuarto(db, quartoId);
  await db.update(quartos).set({ situacao: "livre" }).where(eq(quartos.id, quartoId));
}

// A governança marca um quarto como precisando de limpeza.
export async function marcarSujo(ator: Ator, quartoId: string): Promise<void> {
  exigirPermissao(ator, "quartos.alterar_limpeza");
  await marcarEmLimpeza(db, quartoId);
}
