// O que é: a ação de dar baixa nas parcelas recebidas.
// Onde é usado: financeiro/parcelas/formulario.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { baixarParcelas } from "@/modules/cobranca/pagamentos";

// Dá baixa nas parcelas marcadas e devolve quantas mudaram.
export async function baixarParcelasAcao(
  _e: ResultadoAcao<number> | null,
  d: FormData,
): Promise<ResultadoAcao<number>> {
  return executarAcao(async () => {
    const total = await baixarParcelas(await obterAtor(), {
      ids: d.getAll("ids").map(String),
      recebidaEm: lerTexto(d, "recebidaEm"),
    });
    revalidatePath("/financeiro/parcelas");
    return total;
  });
}
