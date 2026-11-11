// O que é: a ação executada no servidor ao entrar.
// Onde é usado: login/formulario.tsx.

"use server";

import { redirect } from "next/navigation";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { caminhoInterno, lerTexto } from "@/lib/campos";
import { definirCookieSessao } from "@/modules/acesso/sessao-next";
import { autenticar } from "@/modules/acesso/service";

// Faz o login, grava o cookie e volta à página pedida (só deste site).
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
    redirect(trocarSenha ? "/trocar-senha" : caminhoInterno(lerTexto(dados, "voltar")));
  });
}
