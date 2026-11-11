// O que é: a ação de anonimizar um hóspede.
// Onde é usado: admin/lgpd/formulario.tsx (tela LGPD e ficha do hóspede).

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { anonimizarHospede } from "@/modules/lgpd/service";

// Anonimiza e atualiza as telas que mostram o hóspede.
export async function anonimizarAcao(_e: ResultadoAcao<void> | null, d: FormData): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const id = lerTexto(d, "hospedeId");
    await anonimizarHospede(await obterAtor(), id);
    revalidatePath("/admin/lgpd");
    revalidatePath(`/hospedes/${id}`);
  });
}
