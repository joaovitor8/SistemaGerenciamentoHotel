"use server";

import { revalidatePath } from "next/cache";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { salvarHotel } from "@/modules/hotel/service";

export async function salvarHotelAcao(
  _estado: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const texto = (nome: string) => String(d.get(nome) ?? "");
    await salvarHotel(await obterAtor(), {
      nome: texto("nome"),
      documento: texto("documento"),
      telefone: texto("telefone"),
      email: texto("email"),
      endereco: texto("endereco"),
      horarioCheckin: texto("horarioCheckin"),
      horarioCheckout: texto("horarioCheckout"),
      regras: texto("regras"),
      wifiRede: texto("wifiRede"),
      wifiSenha: texto("wifiSenha"),
      prazoGuardaAnos: Number(texto("prazoGuardaAnos")),
    });
    revalidatePath("/admin/hotel");
  });
}
