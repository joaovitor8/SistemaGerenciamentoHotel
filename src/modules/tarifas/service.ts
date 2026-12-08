// O que é: temporadas e cálculo do valor das diárias.
// Onde é usado: tela de tarifas e, a partir da fase 3, na criação de reservas.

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

// Lança TEMPORADA_SOBREPOSTA citando a temporada que já ocupa o período.
// Roda dentro da transação de quem grava; como as transações são em fila, não há corrida.
async function garantirPeriodoLivre(tx: Db, inicio: DataISO, fim: DataISO, ignorarId?: string) {
  // Intervalos fechados [inicio, fim]: o último dia de uma conta como ocupado.
  const outra = await tx
    .colecao(temporadas)
    .buscar((t) => t.id !== ignorarId && t.inicio <= fim && inicio <= t.fim);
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
  return db.transacao(async (tx) => {
    for (const v of dados.valores) await obterCategoria(tx, v.categoriaId);
    await garantirPeriodoLivre(tx, dados.inicio, dados.fim, dados.id);
    const periodo = { nome: dados.nome, inicio: dados.inicio, fim: dados.fim };
    let id = dados.id;
    if (id) {
      const r = await tx.colecao(temporadas).atualizar(id, periodo);
      if (r.length === 0) throw new ErroNaoEncontrado("Temporada");
      await tx.colecao(temporadaValores).remover((v) => v.temporadaId === id);
    } else {
      id = (await tx.colecao(temporadas).inserir(periodo)).id;
    }
    const temporadaId = id;
    for (const v of dados.valores) await tx.colecao(temporadaValores).inserir({ temporadaId, ...v });
    return { id: temporadaId };
  });
}

// Exclui uma temporada. As reservas já feitas mantêm os valores gravados.
export async function excluirTemporada(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "tarifas.configurar");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Temporada");
  await db.transacao(async (tx) => {
    const r = await tx.colecao(temporadas).remover(id);
    if (r.length === 0) throw new ErroNaoEncontrado("Temporada");
    await tx.colecao(temporadaValores).remover((v) => v.temporadaId === id);
  });
}

// Lista as temporadas em ordem de data, com as diárias de cada categoria.
export async function listarTemporadas(ator: Ator) {
  exigirAlgumaPermissao(ator, ["tarifas.ver", "tarifas.configurar"]);
  const lista = (await db.colecao(temporadas).listar()).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const valores = await db.colecao(temporadaValores).listar();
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
  const periodos = new Map(
    (await tx.colecao(temporadas).listar((t) => t.inicio < saida && t.fim >= entrada)).map((t) => [t.id, t]),
  );
  const vigentes = (
    await tx.colecao(temporadaValores).listar((v) => v.categoriaId === categoriaId && periodos.has(v.temporadaId))
  ).map((v) => ({ inicio: periodos.get(v.temporadaId)!.inicio, fim: periodos.get(v.temporadaId)!.fim, valor: v.valor }));
  return noites.map((data) => ({ data, valor: valorDaNoite(data, categoria.valorBase, vigentes) }));
}
