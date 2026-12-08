// O que é: cadastro de categorias e quartos e controle de limpeza.
// Onde é usado: telas de categorias e quartos, tarifas/service.ts e, depois, reservas e check-out.

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, ErroUnico, type Db, type DocDe } from "@/lib/db";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { validar } from "@/lib/validacao";
import { exigirAlgumaPermissao, exigirPermissao, type Ator } from "@/modules/acesso/service";
import { categorias, quartos } from "./schema";

// O limite de valores fica em lib/dinheiro; segue exportado daqui para quem já usa.
export { VALOR_MAXIMO };

export type Categoria = DocDe<typeof categorias>;
export type Quarto = DocDe<typeof quartos>;

// Diz se o erro foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  return erro instanceof ErroUnico;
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
      const r = await db.colecao(categorias).atualizar(id, valores);
      if (r.length === 0) throw new ErroNaoEncontrado("Categoria");
      return { id };
    }
    const nova = await db.colecao(categorias).inserir(valores);
    return { id: nova.id };
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("CATEGORIA_DUPLICADA", "Já existe uma categoria com este nome.");
    throw erro;
  }
}

// Lista as categorias em ordem alfabética.
export async function listarCategorias(ator: Ator, tx: Db = db): Promise<Categoria[]> {
  exigirAlgumaPermissao(ator, ["quartos.ver", "quartos.configurar", "tarifas.ver", "tarifas.configurar"]);
  return (await tx.colecao(categorias).listar()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// Busca uma categoria pelo id, sem checar permissão. Usado por outros módulos.
export async function obterCategoria(tx: Db, id: string): Promise<Categoria> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Categoria");
  const categoria = await tx.colecao(categorias).buscar(id);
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
      const [r] = await db.colecao(quartos).atualizar(id, valores);
      if (!r) throw new ErroNaoEncontrado("Quarto");
      return { id: r.id, codigoQr: r.codigoQr };
    }
    const novo = await db.colecao(quartos).inserir({ ...valores, codigoQr: randomBytes(16).toString("hex") });
    return { id: novo.id, codigoQr: novo.codigoQr };
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("QUARTO_DUPLICADO", `Já existe o quarto ${dados.numero}.`);
    throw erro;
  }
}

// Lista os quartos em ordem numérica, com o nome da categoria.
export async function listarQuartos(ator: Ator, tx: Db = db) {
  exigirAlgumaPermissao(ator, ["quartos.ver", "quartos.configurar"]);
  const cats = new Map((await tx.colecao(categorias).listar()).map((c) => [c.id, c]));
  return (await tx.colecao(quartos).listar((q) => cats.has(q.categoriaId)))
    .sort(ordemDeQuarto)
    .map((q) => {
      const c = cats.get(q.categoriaId)!;
      return {
        id: q.id,
        numero: q.numero,
        categoriaId: q.categoriaId,
        categoria: c.nome,
        capacidade: c.capacidade,
        categoriaAtiva: c.ativa,
        situacao: q.situacao,
        codigoQr: q.codigoQr,
        ativo: q.ativo,
      };
    });
}

// Ordem numérica dos quartos: "2" antes de "10" (primeiro pelo tamanho, depois pelo texto).
export function ordemDeQuarto(a: { numero: string }, b: { numero: string }): number {
  return a.numero.length - b.numero.length || (a.numero < b.numero ? -1 : a.numero > b.numero ? 1 : 0);
}

// Busca um quarto pelo id, sem checar permissão. Usado por outros módulos.
export async function obterQuarto(tx: Db, id: string): Promise<Quarto> {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Quarto");
  const quarto = await tx.colecao(quartos).buscar(id);
  if (!quarto) throw new ErroNaoEncontrado("Quarto");
  return quarto;
}

// Busca o quarto pelo código impresso no QR da porta.
export async function obterQuartoPorCodigo(ator: Ator, codigoQr: string): Promise<Quarto> {
  exigirPermissao(ator, "quartos.ver");
  const quarto = await db.colecao(quartos).buscar((q) => q.codigoQr === codigoQr);
  if (!quarto) throw new ErroNaoEncontrado("Quarto");
  return quarto;
}

// Coloca o quarto em limpeza. Chamado pelo check-out, dentro da mesma transação.
export async function marcarEmLimpeza(tx: Db, quartoId: string): Promise<void> {
  await obterQuarto(tx, quartoId);
  await tx.colecao(quartos).atualizar(quartoId, { situacao: "limpeza" });
}

// A governança libera o quarto depois da limpeza.
export async function marcarLimpo(ator: Ator, quartoId: string): Promise<void> {
  exigirPermissao(ator, "quartos.alterar_limpeza");
  await obterQuarto(db, quartoId);
  await db.colecao(quartos).atualizar(quartoId, { situacao: "livre" });
}

// A governança marca um quarto como precisando de limpeza.
export async function marcarSujo(ator: Ator, quartoId: string): Promise<void> {
  exigirPermissao(ator, "quartos.alterar_limpeza");
  await marcarEmLimpeza(db, quartoId);
}
