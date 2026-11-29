// O que é: a ação executada no servidor ao entrar.
// Onde é usado: login/formulario.tsx.

"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { caminhoInterno, lerTexto } from "@/lib/campos";
import { ErroNegocio } from "@/lib/erros";
import { limitar } from "@/lib/limite";
import { definirCookieSessao } from "@/modules/acesso/sessao-next";
import { autenticar, entrarDemonstracao } from "@/modules/acesso/service";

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

// Modo demonstração: entra numa conta de demonstração sem senha (o serviço confere DEMO=1 e a lista).
export async function entrarDemoAcao(
  _estado: ResultadoAcao<void> | null,
  dados: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!limitar(`demo:${ip}`, 20, 60_000))
      throw new ErroNegocio("MUITAS_ENTRADAS", "Muitas entradas seguidas. Aguarde um minuto e tente de novo.");
    await definirCookieSessao(await entrarDemonstracao(lerTexto(dados, "email")));
    redirect(caminhoInterno(lerTexto(dados, "voltar")));
  });
}
