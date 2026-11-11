// O que é: as ações do painel de quartos: limpeza e manutenção.
// Onde é usado: quartos/acoes.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { marcarLimpo, marcarSujo } from "@/modules/quartos/service";
import { criarBloqueio, encerrarBloqueio } from "@/modules/reservas/service";

type Resultado = ResultadoAcao<void>;

// Atualiza o painel e o mapa depois de uma mudança.
function atualizar() {
  revalidatePath("/quartos");
  revalidatePath("/mapa");
}

// A governança libera o quarto depois da limpeza.
export async function marcarLimpoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await marcarLimpo(await obterAtor(), lerTexto(d, "quartoId"));
    atualizar();
  });
}

// Marca que o quarto precisa de limpeza.
export async function marcarSujoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await marcarSujo(await obterAtor(), lerTexto(d, "quartoId"));
    atualizar();
  });
}

// Bloqueia o quarto para manutenção.
export async function bloquearAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await criarBloqueio(await obterAtor(), {
      quartoId: lerTexto(d, "quartoId"),
      inicio: lerTexto(d, "inicio"),
      fim: lerTexto(d, "fim"),
      motivo: lerTexto(d, "motivo"),
    });
    atualizar();
  });
}

// Encerra a manutenção do quarto.
export async function encerrarBloqueioAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await encerrarBloqueio(await obterAtor(), lerTexto(d, "bloqueioId"));
    atualizar();
  });
}
