// O que é: a ação executada no servidor ao trocar a senha.
// Onde é usado: trocar-senha/formulario.tsx.

"use server";

import { redirect } from "next/navigation";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { definirCookieSessao, obterAtorOpcional } from "@/modules/acesso/sessao-next";
import { abrirSessao, trocarSenha } from "@/modules/acesso/service";

// Troca a senha, abre uma nova sessão e vai ao início.
export async function trocarSenhaAcao(
  _estado: ResultadoAcao<void> | null,
  dados: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const ator = await obterAtorOpcional();
    if (!ator) redirect("/login");
    await trocarSenha(ator, String(dados.get("atual") ?? ""), String(dados.get("nova") ?? ""));
    // Trocar a senha encerra todas as sessões, inclusive esta.
    await definirCookieSessao(await abrirSessao(ator.usuarioId));
    redirect("/");
  });
}
