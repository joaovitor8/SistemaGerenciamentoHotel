// O que é: as ações de salvar e excluir temporadas.
// Onde é usado: admin/tarifas/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { lerTexto, lerValor } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { ErroValidacao } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { excluirTemporada, salvarTemporada } from "@/modules/tarifas/service";

const PREFIXO = "valor_";

// Salva a temporada. Cada campo "valor_<categoria>" preenchido vira uma diária.
export async function salvarTemporadaAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const valores = [...d.keys()]
      .filter((nome) => nome.startsWith(PREFIXO))
      .map((nome) => ({ categoriaId: nome.slice(PREFIXO.length), valor: lerValor(d, nome) }))
      .filter((v): v is { categoriaId: string; valor: number } => v.valor !== null);
    try {
      await salvarTemporada(await obterAtor(), {
        id: lerTexto(d, "id") || undefined,
        nome: lerTexto(d, "nome"),
        inicio: lerTexto(d, "inicio"),
        fim: lerTexto(d, "fim"),
        valores,
      });
    } catch (erro) {
      // O serviço aponta o erro como "valores.0.valor"; a tela conhece o campo pela categoria.
      if (erro instanceof ErroValidacao) {
        const campos = Object.fromEntries(
          Object.entries(erro.campos).map(([campo, mensagem]) => {
            const posicao = /^valores\.(\d+)\.valor$/.exec(campo);
            return [posicao ? `${PREFIXO}${valores[Number(posicao[1])].categoriaId}` : campo, mensagem];
          }),
        );
        throw new ErroValidacao(campos);
      }
      throw erro;
    }
    revalidatePath("/admin/tarifas");
  });
}

// Exclui a temporada e atualiza a página.
export async function excluirTemporadaAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    await excluirTemporada(await obterAtor(), lerTexto(d, "id"));
    revalidatePath("/admin/tarifas");
  });
}
