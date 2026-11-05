"use server";

import { redirect } from "next/navigation";
import { limparCookieSessao, obterTokenSessao } from "@/modules/acesso/sessao-next";
import { encerrarSessao } from "@/modules/acesso/service";

export async function sairAcao(): Promise<void> {
  const token = await obterTokenSessao();
  if (token) await encerrarSessao(token);
  await limparCookieSessao();
  redirect("/login");
}
