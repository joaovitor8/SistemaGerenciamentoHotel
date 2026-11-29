// O que é: liga a sessão ao cookie do navegador.
// Onde é usado: páginas e ações em src/app, sempre no servidor.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESSAO as COOKIE } from "./cookie";
import { atorDaSessao, type Ator } from "./service";

// Lê o token no cookie.
export async function obterTokenSessao(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

// Devolve o usuário logado, ou null se não houver.
export async function obterAtorOpcional(): Promise<(Ator & { trocarSenha: boolean }) | null> {
  const token = await obterTokenSessao();
  return token ? atorDaSessao(token) : null;
}

// Devolve o usuário logado, ou redireciona se não puder continuar.
// Vale para páginas e ações: quem tem senha temporária só pode trocá-la.
export async function obterAtor(): Promise<Ator> {
  const ator = await obterAtorOpcional();
  // Cookie de uma sessão que acabou (expirou, saiu de outro lugar ou a demonstração foi recriada): limpa antes.
  if (!ator) redirect((await obterTokenSessao()) ? "/sessao-expirada" : "/login");
  if (ator.trocarSenha) redirect("/trocar-senha");
  return ator;
}

// Grava o token no cookie protegido.
export async function definirCookieSessao(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

// Apaga o cookie da sessão.
export async function limparCookieSessao(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
