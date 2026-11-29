// O que é: apaga o cookie de uma sessão que não vale mais e volta ao início.
// Onde é usado: obterAtor (acesso/sessao-next.ts) manda para cá quem tem cookie sem sessão válida.
// Sem isso, na demonstração, quem volta depois da recriação diária nunca mais veria a apresentação.

import { NextResponse } from "next/server";
import { COOKIE_SESSAO } from "@/modules/acesso/cookie";

// O início decide: apresentação (demonstração) ou login.
export function GET(requisicao: Request) {
  const resposta = NextResponse.redirect(new URL("/", requisicao.url));
  resposta.cookies.delete(COOKIE_SESSAO);
  return resposta;
}
