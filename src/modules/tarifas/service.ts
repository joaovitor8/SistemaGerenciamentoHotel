// O que é: temporadas e cálculo do valor das diárias.
// Onde é usado: tela de tarifas e, a partir da fase 3, na criação de reservas.

import { and, asc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { formatarData, noitesEntre, type DataISO } from "@/lib/datas";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirAlgumaPermissao, exigirPermissao, type Ator } from "@/modules/acesso/service";
import { obterCategoria, VALOR_MAXIMO } from "@/modules/quartos/service";
import { valorDaNoite } from "./rules";
import { temporadas, temporadaValores } from "./schema";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

const esquemaTemporada = z
  .object({
    id: z.uuid().optional(),
    nome: z.string().trim().min(1, "Informe o nome."),
    inicio: z.string().regex(DATA, "Informe a data de início."),
    fim: z.string().regex(DATA, "Informe a data de fim."),
    valores: z.array(
      z.object({
        categoriaId: z.string(),
        valor: z
          .number()
          .int()
          .min(1, "Informe uma diária maior que zero.")
          .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
      }),
    ),
  })
  .refine((t) => t.fim >= t.inicio, { message: "O fim não pode ser antes do início.", path: ["fim"] })
  .refine((t) => new Set(t.valores.map((v) => v.categoriaId)).size === t.valores.length, {
    message: "Cada categoria só pode ter um valor.",
    path: ["valores"],
  });

const SOBREPOSTA = "O período se sobrepõe a outra temporada.";

// Diz se o erro do banco veio da regra que impede temporadas sobrepostas.
function ehSobreposicao(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23P01";
}

// Lança TEMPORADA_SOBREPOSTA citando a temporada que já ocupa o período.
async function garantirPeriodoLivre(tx: Db, inicio: DataISO, fim: DataISO, ignorarId?: string) {
  const [outra] = await tx
    .select()
    .from(temporadas)
    .where(
      and(
        sql`daterange(${temporadas.inicio}, ${temporadas.fim}, '[]') && daterange(${inicio}::date, ${fim}::date, '[]')`,
        ignorarId ? ne(temporadas.id, ignorarId) : undefined,
      ),
    )
    .limit(1);
  if (outra)
    throw new ErroNegocio(
      "TEMPORADA_SOBREPOSTA",
      `O período se sobrepõe à temporada ${outra.nome} (${formatarData(outra.inicio)} a ${formatarData(outra.fim)}).`,
    );
}

// Cria ou edita uma temporada com as diárias de cada categoria.
export async function salvarTemporada(
  ator: Ator,
  entrada: {
    id?: string;
    nome: string;
    inicio: DataISO;
    fim: DataISO;
    valores: { categoriaId: string; valor: number }[];
  },
): Promise<{ id: string }> {
  exigirPermissao(ator, "tarifas.configurar");
  const dados = validar(esquemaTemporada, entrada);
  try {
    return await db.transaction(async (tx) => {
      for (const v of dados.valores) await obterCategoria(tx, v.categoriaId);
      await garantirPeriodoLivre(tx, dados.inicio, dados.fim, dados.id);
      const periodo = { nome: dados.nome, inicio: dados.inicio, fim: dados.fim };
      let id = dados.id;
      if (id) {
        const r = await tx
          .update(temporadas)
          .set(periodo)
          .where(eq(temporadas.id, id))
          .returning({ id: temporadas.id });
        if (r.length === 0) throw new ErroNaoEncontrado("Temporada");
        await tx.delete(temporadaValores).where(eq(temporadaValores.temporadaId, id));
      } else {
        [{ id }] = await tx.insert(temporadas).values(periodo).returning({ id: temporadas.id });
      }
      const temporadaId = id!;
      if (dados.valores.length > 0)
        await tx
          .insert(temporadaValores)
          .values(dados.valores.map((v) => ({ temporadaId, ...v })));
      return { id: temporadaId };
    });
  } catch (erro) {
    if (ehSobreposicao(erro)) throw new ErroNegocio("TEMPORADA_SOBREPOSTA", SOBREPOSTA);
    throw erro;
  }
}

// Exclui uma temporada. As reservas já feitas mantêm os valores gravados.
export async function excluirTemporada(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "tarifas.configurar");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Temporada");
  const r = await db.delete(temporadas).where(eq(temporadas.id, id)).returning({ id: temporadas.id });
  if (r.length === 0) throw new ErroNaoEncontrado("Temporada");
}

// Lista as temporadas em ordem de data, com as diárias de cada categoria.
export async function listarTemporadas(ator: Ator) {
  exigirAlgumaPermissao(ator, ["tarifas.ver", "tarifas.configurar"]);
  const lista = await db.select().from(temporadas).orderBy(asc(temporadas.inicio));
  const valores = await db.select().from(temporadaValores);
  return lista.map((t) => ({
    ...t,
    valores: valores
      .filter((v) => v.temporadaId === t.id)
      .map(({ categoriaId, valor }) => ({ categoriaId, valor })),
  }));
}

// Calcula o valor de cada noite de uma estadia, da entrada até a véspera da saída.
export async function calcularNoites(
  tx: Db,
  categoriaId: string,
  entrada: DataISO,
  saida: DataISO,
): Promise<{ data: DataISO; valor: number }[]> {
  const categoria = await obterCategoria(tx, categoriaId);
  const noites = noitesEntre(entrada, saida);
  if (noites.length === 0) return [];
  const vigentes = await tx
    .select({ inicio: temporadas.inicio, fim: temporadas.fim, valor: temporadaValores.valor })
    .from(temporadas)
    .innerJoin(temporadaValores, eq(temporadaValores.temporadaId, temporadas.id))
    .where(
      and(
        eq(temporadaValores.categoriaId, categoriaId),
        lt(temporadas.inicio, saida),
        gte(temporadas.fim, entrada),
      ),
    );
  return noites.map((data) => ({ data, valor: valorDaNoite(data, categoria.valorBase, vigentes) }));
}
