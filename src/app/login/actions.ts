"use server";

import { redirect } from "next/navigation";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { definirCookieSessao } from "@/modules/acesso/sessao-next";
import { autenticar } from "@/modules/acesso/service";

export async function entrarAcao(
  _estado: ResultadoAcao<void> | null,
  dados: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const { token, trocarSenha } = await autenticar(
      String(dados.get("email") ?? ""),
      String(dados.get("senha") ?? ""),
    );
    await definirCookieSessao(token);
    redirect(trocarSenha ? "/trocar-senha" : "/");
  });
}
