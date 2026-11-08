// O que é: a ação que salva categorias de quarto.
// Onde é usado: admin/categorias/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerNumero, lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { salvarCategoria } from "@/modules/quartos/service";

// Cria ou edita a categoria. A diária chega em reais e é gravada em centavos.
export async function salvarCategoriaAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const id = lerTexto(d, "id") || undefined;
    await salvarCategoria(await obterAtor(), {
      id,
      nome: lerTexto(d, "nome"),
      capacidade: lerNumero(d, "capacidade"),
      valorBase: lerValor(d, "valorBase") ?? Number.NaN,
      ativa: id ? d.get("ativa") === "on" : undefined,
    });
    revalidatePath("/admin/categorias");
  });
}
