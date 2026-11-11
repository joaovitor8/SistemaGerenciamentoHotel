// O que é: a ação de revogar o link do hóspede.
// Onde é usado: reservas/[id]/link-formulario.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { revogarLink } from "@/modules/qrcode/service";

// Revoga o link ativo da reserva e atualiza a ficha.
export async function revogarLinkAcao(_e: ResultadoAcao<void> | null, d: FormData): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    await revogarLink(await obterAtor(), reservaId);
    revalidatePath(`/reservas/${reservaId}`);
  });
}
