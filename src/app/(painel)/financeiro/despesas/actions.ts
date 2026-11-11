// O que é: as ações de despesas e suas categorias.
// Onde é usado: financeiro/despesas/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { criarDespesa, FORMAS_DESPESA, pagarDespesa, salvarCategoriaDespesa } from "@/modules/caixa/despesas";

type Resultado = ResultadoAcao<void>;
const ROTA = "/financeiro/despesas";

// Lê a forma de pagamento do formulário, se for uma das conhecidas.
function lerForma(d: FormData) {
  return FORMAS_DESPESA.find((f) => f === lerTexto(d, "forma"));
}

// Cria uma categoria de despesa.
export async function categoriaDespesaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await salvarCategoriaDespesa(await obterAtor(), { nome: lerTexto(d, "nome") });
    revalidatePath(ROTA);
  });
}

// Registra uma despesa a pagar ou já paga.
export async function criarDespesaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    const paga = lerTexto(d, "situacao") === "paga";
    await criarDespesa(await obterAtor(), {
      categoriaId: lerTexto(d, "categoriaId"),
      descricao: lerTexto(d, "descricao"),
      valor: lerValor(d, "valor") ?? Number.NaN,
      data: lerTexto(d, "data"),
      situacao: paga ? "paga" : "a_pagar",
      forma: paga ? lerForma(d) : undefined,
      doCaixa: paga && d.get("doCaixa") === "on",
    });
    revalidatePath(ROTA);
    revalidatePath("/financeiro/caixa");
  });
}

// Marca uma despesa como paga.
export async function pagarDespesaAcao(_e: Resultado | null, d: FormData): Promise<Resultado> {
  return executarAcao(async () => {
    await pagarDespesa(await obterAtor(), {
      id: lerTexto(d, "id"),
      forma: lerForma(d) ?? "pix",
      doCaixa: d.get("doCaixa") === "on",
    });
    revalidatePath(ROTA);
    revalidatePath("/financeiro/caixa");
  });
}
