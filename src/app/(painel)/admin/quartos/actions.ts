// O que é: a ação que salva quartos.
// Onde é usado: admin/quartos/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { exigirPermissao } from "@/modules/acesso/service";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { salvarQuarto } from "@/modules/quartos/service";
import { alocacoesFuturas } from "@/modules/reservas/service";

// Impede desativar o quarto que ainda tem reservas de hoje em diante.
async function exigirSemReservas(filtro: Parameters<typeof alocacoesFuturas>[1], nome: string) {
  const futuras = await alocacoesFuturas(db, filtro);
  if (futuras.length === 0) return;
  throw new ErroNegocio(
    "QUARTO_COM_RESERVAS",
    `${nome} tem ${futuras.length} reserva(s) a partir de ${formatarData(futuras[0].entrada)}. Troque o quarto ou cancele essas reservas antes de desativar.`,
    `/reservas/${futuras[0].reservaId}`,
  );
}

// Cria ou edita o quarto.
export async function salvarQuartoAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    // A permissão vem antes de qualquer consulta, para não revelar reservas a quem não pode ver.
    const ator = await obterAtor();
    exigirPermissao(ator, "quartos.configurar");
    const id = lerTexto(d, "id") || undefined;
    const ativo = id ? d.get("ativo") === "on" : undefined;
    if (id && ativo === false) await exigirSemReservas({ quartoId: id }, `O quarto ${lerTexto(d, "numero")}`);
    await salvarQuarto(ator, {
      id,
      numero: lerTexto(d, "numero"),
      categoriaId: lerTexto(d, "categoriaId"),
      ativo,
    });
    revalidatePath("/admin/quartos");
  });
}
