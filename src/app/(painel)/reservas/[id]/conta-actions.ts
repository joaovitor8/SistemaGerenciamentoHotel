// O que é: as ações da conta da reserva: extras, descontos, pagamentos, estornos e comprovantes.
// Onde é usado: reservas/[id]/conta-formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerNumero, lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { emitirComprovante } from "@/modules/cobranca/comprovantes";
import { estornarPagamento, registrarPagamento, type FormaPagamento } from "@/modules/cobranca/pagamentos";
import { concederDesconto, lancarExtra } from "@/modules/cobranca/service";

type Resultado = ResultadoAcao<void>;

// Atualiza a página da reserva e o caixa depois de mexer na conta.
function atualizar(reservaId: string) {
  revalidatePath(`/reservas/${reservaId}`);
  revalidatePath("/financeiro/caixa");
}

// Lança um extra na conta.
export async function lancarExtraAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    await lancarExtra(await obterAtor(), {
      reservaId,
      descricao: lerTexto(d, "descricao"),
      valor: lerValor(d, "valor") ?? Number.NaN,
    });
    atualizar(reservaId);
  });
}

// Concede um desconto na conta.
export async function descontoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    await concederDesconto(await obterAtor(), {
      reservaId,
      descricao: lerTexto(d, "descricao"),
      valor: lerValor(d, "valor") ?? Number.NaN,
    });
    atualizar(reservaId);
  });
}

// Registra um pagamento. A taxa em "2,99" vira 299 pontos-base (mesma conta dos centavos).
export async function pagamentoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    // O serviço valida a forma e as parcelas; aqui só repassamos o que veio.
    const forma = lerTexto(d, "forma") as FormaPagamento;
    const credito = forma === "cartao_credito";
    await registrarPagamento(await obterAtor(), {
      reservaId,
      forma,
      valor: lerValor(d, "valor") ?? Number.NaN,
      autorizacao: lerTexto(d, "autorizacao"),
      parcelas: credito ? lerNumero(d, "parcelas") : undefined,
      taxaBp: credito ? (lerValor(d, "taxa") ?? undefined) : undefined,
      chaveIdempotencia: lerTexto(d, "chave"),
    });
    atualizar(reservaId);
  });
}

// Estorna um pagamento, total ou em parte.
export async function estornoAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    await estornarPagamento(await obterAtor(), {
      pagamentoId: lerTexto(d, "pagamentoId"),
      valor: lerValor(d, "valor") ?? undefined,
      motivo: lerTexto(d, "motivo"),
      chaveIdempotencia: lerTexto(d, "chave"),
    });
    atualizar(reservaId);
  });
}

// Emite o extrato da conta ou o comprovante de um pagamento.
export async function comprovanteAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const reservaId = lerTexto(d, "reservaId");
    const pagamentoId = lerTexto(d, "pagamentoId");
    await emitirComprovante(await obterAtor(), {
      tipo: pagamentoId ? "pagamento" : "extrato_fechamento",
      reservaId,
      pagamentoId: pagamentoId || undefined,
    });
    atualizar(reservaId);
  });
}
