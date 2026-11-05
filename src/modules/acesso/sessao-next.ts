import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { atorDaSessao, type Ator } from "./service";

const COOKIE = "sessao_hotel";

export async function obterTokenSessao(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

export async function obterAtorOpcional(): Promise<(Ator & { trocarSenha: boolean }) | null> {
  const token = await obterTokenSessao();
  return token ? atorDaSessao(token) : null;
}

// Vale para páginas e ações: quem tem senha temporária só pode trocá-la.
export async function obterAtor(): Promise<Ator> {
  const ator = await obterAtorOpcional();
  if (!ator) redirect("/login");
  if (ator.trocarSenha) redirect("/trocar-senha");
  return ator;
}

export async function definirCookieSessao(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function limparCookieSessao(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
