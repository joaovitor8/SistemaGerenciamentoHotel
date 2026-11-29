// O que é: decide, antes da página, o que o endereço principal mostra.
// Onde é usado: o Next.js roda em toda requisição a "/" (veja config.matcher).
// Na demonstração (DEMO=1), quem chega sem sessão vê a apresentação; com sessão, o painel de sempre.

import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO } from "@/modules/acesso/cookie";

// Só olha se o cookie existe; quem decide se a sessão vale é o painel (cookie inválido vai ao login).
export function proxy(requisicao: NextRequest) {
  if (process.env.DEMO === "1" && !requisicao.cookies.has(COOKIE_SESSAO))
    return NextResponse.rewrite(new URL("/apresentacao", requisicao.url));
  return NextResponse.next();
}

export const config = { matcher: "/" };
