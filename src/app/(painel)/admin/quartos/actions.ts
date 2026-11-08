// O que é: a ação que salva quartos.
// Onde é usado: admin/quartos/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { salvarQuarto } from "@/modules/quartos/service";

// Cria ou edita o quarto.
export async function salvarQuartoAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const id = lerTexto(d, "id") || undefined;
    await salvarQuarto(await obterAtor(), {
      id,
      numero: lerTexto(d, "numero"),
      categoriaId: lerTexto(d, "categoriaId"),
      ativo: id ? d.get("ativo") === "on" : undefined,
    });
    revalidatePath("/admin/quartos");
  });
}
