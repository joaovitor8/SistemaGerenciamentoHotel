// O que é: as ações do caixa: abrir, sangria, reforço e fechar.
// Onde é usado: financeiro/caixa/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { abrirTurno, fecharTurno, registrarReforco, registrarSangria } from "@/modules/caixa/service";

type Resultado = ResultadoAcao<void>;
const ROTA = "/financeiro/caixa";

// Abre o turno com o valor inicial da gaveta.
export async function abrirCaixaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await abrirTurno(await obterAtor(), { valorInicial: lerValor(d, "valorInicial") ?? Number.NaN });
    revalidatePath(ROTA);
  });
}

// Registra uma sangria ou um reforço, conforme o campo "tipo".
export async function movimentoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const entrada = { valor: lerValor(d, "valor") ?? Number.NaN, motivo: lerTexto(d, "motivo") };
    const ator = await obterAtor();
    if (lerTexto(d, "tipo") === "sangria") await registrarSangria(ator, entrada);
    else await registrarReforco(ator, entrada);
    revalidatePath(ROTA);
  });
}

// Fecha o turno com o valor contado.
export async function fecharCaixaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await fecharTurno(await obterAtor(), {
      turnoId: lerTexto(d, "turnoId"),
      valorContado: lerValor(d, "valorContado") ?? Number.NaN,
    });
    revalidatePath(ROTA);
  });
}
