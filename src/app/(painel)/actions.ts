// O que é: a ação de sair do sistema.
// Onde é usado: botão Sair, enviado pelo (painel)/layout.tsx.

"use server";

import { redirect } from "next/navigation";
import { limparCookieSessao, obterTokenSessao } from "@/modules/acesso/sessao-next";
import { encerrarSessao } from "@/modules/acesso/service";

// Encerra a sessão, apaga o cookie e volta ao login.
export async function sairAcao(): Promise<void> {
  const token = await obterTokenSessao();
  if (token) await encerrarSessao(token);
  await limparCookieSessao();
  redirect("/login");
}
