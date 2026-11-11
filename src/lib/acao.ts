// O que é: executa as ações de servidor e transforma erros em respostas para a tela.
// Onde é usado: em todos os actions.ts de formulário. O tipo ResultadoAcao vai para src/ui.

import { randomBytes } from "node:crypto";
import { ErroNaoEncontrado, ErroNegocio, ErroPermissao, ErroValidacao } from "./erros";
import { registrarErro } from "./log";

// Resposta de uma ação: os dados em caso de sucesso, ou o erro.
export type ResultadoAcao<T> =
  | { ok: true; dados: T }
  | {
      ok: false;
      tipo: "negocio" | "permissao" | "validacao" | "nao_encontrado" | "inesperado";
      mensagem: string;
      campos?: Record<string, string>;
      link?: string;
      ocorrencia?: string;
    };

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Gera o código que o usuário informa ao suporte em erros inesperados.
function novaOcorrencia(): string {
  return Array.from(randomBytes(8), (b) => ALFABETO[b % ALFABETO.length]).join("");
}

// Diz se o erro é um redirecionamento do Next, e não uma falha real.
// redirect() e notFound() do Next funcionam lançando erros com `digest`.
function ehControleDoNext(erro: unknown): boolean {
  const digest = (erro as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

// Roda a função e devolve sucesso ou erro, sem mostrar detalhes internos ao usuário.
export async function executarAcao<T>(fn: () => Promise<T>): Promise<ResultadoAcao<T>> {
  try {
    return { ok: true, dados: await fn() };
  } catch (erro) {
    if (ehControleDoNext(erro)) throw erro;
    if (erro instanceof ErroNegocio)
      return { ok: false, tipo: "negocio", mensagem: erro.message, link: erro.link };
    if (erro instanceof ErroPermissao)
      return { ok: false, tipo: "permissao", mensagem: erro.message };
    if (erro instanceof ErroValidacao)
      return { ok: false, tipo: "validacao", mensagem: erro.message, campos: erro.campos };
    if (erro instanceof ErroNaoEncontrado)
      return { ok: false, tipo: "nao_encontrado", mensagem: erro.message };
    const ocorrencia = novaOcorrencia();
    registrarErro(ocorrencia, erro);
    return {
      ok: false,
      tipo: "inesperado",
      mensagem: `Algo deu errado. Informe o código ${ocorrencia} ao suporte.`,
      ocorrencia,
    };
  }
}
