"use server";

import { revalidatePath } from "next/cache";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { excluirPerfil, salvarPerfil } from "@/modules/acesso/gestao";
import type { Permissao } from "@/modules/acesso/permissoes";
import { obterAtor } from "@/modules/acesso/sessao-next";

const ROTA = "/admin/perfis";

export async function salvarPerfilAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const id = d.get("id");
    await salvarPerfil(await obterAtor(), {
      id: id ? String(id) : undefined,
      nome: String(d.get("nome") ?? ""),
      permissoes: d.getAll("permissoes").map(String) as Permissao[],
    });
    revalidatePath(ROTA);
  });
}

export async function excluirPerfilAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    await excluirPerfil(await obterAtor(), String(d.get("id")));
    revalidatePath(ROTA);
  });
}
