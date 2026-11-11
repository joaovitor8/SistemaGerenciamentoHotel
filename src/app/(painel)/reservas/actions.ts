// O que é: as ações de reservas, check-in, check-out e chegada sem reserva.
// Onde é usado: telas em src/app/(painel)/reservas e hospedagens/nova.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lerNumero, lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { checkinSemReserva, fazerCheckin, fazerCheckout, type Acompanhante } from "@/modules/hospedagens/service";
import { buscarHospedes, criarHospede } from "@/modules/hospedes/service";
import {
  ajustarValorNoite,
  alterarDatas,
  cancelarReserva,
  confirmarReserva,
  criarReserva,
  marcarNaoCompareceu,
  trocarQuarto,
} from "@/modules/reservas/service";

type Resultado = ResultadoAcao<void>;

// Atualiza as telas que mostram a reserva e a ocupação.
function atualizarTelas(reservaId: string) {
  revalidatePath(`/reservas/${reservaId}`);
  revalidatePath("/mapa");
  revalidatePath("/quartos");
}

// Lê os acompanhantes enviados como "acompanhante_nome_0", "acompanhante_documento_0" etc.
function lerAcompanhantes(d: FormData): Acompanhante[] {
  return [...d.keys()]
    .filter((k) => k.startsWith("acompanhante_nome_"))
    .map((k) => k.slice("acompanhante_nome_".length))
    .map((i) => ({
      nome: lerTexto(d, `acompanhante_nome_${i}`),
      documento: lerTexto(d, `acompanhante_documento_${i}`),
    }))
    .filter((a) => a.nome.trim() !== "" || a.documento.trim() !== "");
}

// Procura hóspedes enquanto a pessoa digita, para escolher o titular.
export async function buscarHospedesAcao(
  termo: string,
): Promise<ResultadoAcao<{ id: string; nome: string; documento: string | null }[]>> {
  return executarAcao(async () => {
    const { itens } = await buscarHospedes(await obterAtor(), { termo, pagina: 1 });
    return itens.slice(0, 8).map((h) => ({ id: h.id, nome: h.nome, documento: h.cpf ?? h.passaporte }));
  });
}

// Cadastra rapidamente um hóspede só com o nome, para não interromper a reserva.
export async function criarHospedeRapidoAcao(nome: string): Promise<ResultadoAcao<{ id: string; nome: string }>> {
  return executarAcao(async () => {
    const h = await criarHospede(await obterAtor(), { nome, nacionalidade: "Brasil" });
    return { id: h.id, nome: h.nome };
  });
}

// Cria a reserva e abre a página dela.
export async function criarReservaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reserva = await criarReserva(await obterAtor(), {
      titularId: lerTexto(d, "titularId"),
      quartoId: lerTexto(d, "quartoId"),
      entrada: lerTexto(d, "entrada"),
      saida: lerTexto(d, "saida"),
      numeroHospedes: lerNumero(d, "numeroHospedes"),
      situacao: lerTexto(d, "situacao") === "pendente" ? "pendente" : "confirmada",
      observacoes: lerTexto(d, "observacoes"),
    });
    revalidatePath("/mapa");
    redirect(`/reservas/${reserva.id}`);
  });
}

// Confirma uma reserva pendente.
export async function confirmarReservaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await confirmarReserva(await obterAtor(), id);
    atualizarTelas(id);
  });
}

// Altera as datas da reserva.
export async function alterarDatasAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await alterarDatas(await obterAtor(), { reservaId: id, entrada: lerTexto(d, "entrada"), saida: lerTexto(d, "saida") });
    atualizarTelas(id);
  });
}

// Troca o quarto da reserva.
export async function trocarQuartoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await trocarQuarto(await obterAtor(), { reservaId: id, quartoId: lerTexto(d, "quartoId") });
    atualizarTelas(id);
  });
}

// Ajusta o valor de uma noite, com motivo.
export async function ajustarValorAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await ajustarValorNoite(await obterAtor(), {
      reservaId: id,
      data: lerTexto(d, "data"),
      valor: lerValor(d, "valor") ?? Number.NaN,
      motivo: lerTexto(d, "motivo"),
    });
    atualizarTelas(id);
  });
}

// Cancela a reserva com motivo.
export async function cancelarReservaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await cancelarReserva(await obterAtor(), { reservaId: id, motivo: lerTexto(d, "motivo") });
    atualizarTelas(id);
  });
}

// Marca que o hóspede não veio.
export async function naoCompareceuAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await marcarNaoCompareceu(await obterAtor(), id);
    atualizarTelas(id);
  });
}

// Faz o check-in da reserva.
export async function checkinAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const id = lerTexto(d, "reservaId");
    await fazerCheckin(await obterAtor(), { reservaId: id, acompanhantes: lerAcompanhantes(d) });
    atualizarTelas(id);
  });
}

// Faz o check-out da hospedagem.
export async function checkoutAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await fazerCheckout(await obterAtor(), {
      hospedagemId: lerTexto(d, "hospedagemId"),
      manterNoitesNaoUsadas: d.get("manterNoites") === "on",
    });
    atualizarTelas(lerTexto(d, "reservaId"));
  });
}

// Chegada sem reserva: cria a reserva para hoje, faz o check-in e abre a página da reserva.
export async function chegadaSemReservaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const hospedagem = await checkinSemReserva(await obterAtor(), {
      titularId: lerTexto(d, "titularId"),
      quartoId: lerTexto(d, "quartoId"),
      saida: lerTexto(d, "saida"),
      numeroHospedes: lerNumero(d, "numeroHospedes"),
      acompanhantes: lerAcompanhantes(d),
    });
    revalidatePath("/quartos");
    revalidatePath("/mapa");
    redirect(`/reservas/${hospedagem.reservaId}`);
  });
}
