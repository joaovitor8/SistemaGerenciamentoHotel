// O que é: a ação que salva categorias de quarto.
// Onde é usado: admin/categorias/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerNumero, lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { exigirPermissao } from "@/modules/acesso/service";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { salvarCategoria } from "@/modules/quartos/service";
import { alocacoesFuturas } from "@/modules/reservas/service";

// Impede desativar a categoria que ainda tem reservas de hoje em diante.
async function exigirSemReservas(filtro: Parameters<typeof alocacoesFuturas>[1], nome: string) {
  const futuras = await alocacoesFuturas(db, filtro);
  if (futuras.length === 0) return;
  throw new ErroNegocio(
    "CATEGORIA_COM_RESERVAS",
    `${nome} tem ${futuras.length} reserva(s) a partir de ${formatarData(futuras[0].entrada)}. Troque o quarto ou cancele essas reservas antes de desativar.`,
    `/reservas/${futuras[0].reservaId}`,
  );
}

// Cria ou edita a categoria. A diária chega em reais e é gravada em centavos.
export async function salvarCategoriaAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    // A permissão vem antes de qualquer consulta, para não revelar reservas a quem não pode ver.
    const ator = await obterAtor();
    exigirPermissao(ator, "quartos.configurar");
    const id = lerTexto(d, "id") || undefined;
    const ativa = id ? d.get("ativa") === "on" : undefined;
    if (id && ativa === false)
      await exigirSemReservas({ categoriaId: id }, `A categoria ${lerTexto(d, "nome")}`);
    await salvarCategoria(ator, {
      id,
      nome: lerTexto(d, "nome"),
      capacidade: lerNumero(d, "capacidade"),
      valorBase: lerValor(d, "valorBase") ?? Number.NaN,
      ativa,
    });
    revalidatePath("/admin/categorias");
  });
}
