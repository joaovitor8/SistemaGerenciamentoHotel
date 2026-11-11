// O que é: entrega o PDF de um comprovante.
// Onde é usado: links "Baixar" na conta da reserva (rota /comprovantes/[id]/pdf).

import { ErroNaoEncontrado, ErroPermissao } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { baixarComprovante } from "@/modules/cobranca/comprovantes";

// Confere o login e a permissão e devolve o PDF para abrir no navegador.
export async function GET(_requisicao: Request, { params }: { params: Promise<{ id: string }> }) {
  const ator = await obterAtor();
  try {
    const { pdf, nomeArquivo } = await baixarComprovante(ator, (await params).id);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${nomeArquivo}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (erro) {
    if (erro instanceof ErroPermissao) return new Response("Acesso negado.", { status: 403 });
    if (erro instanceof ErroNaoEncontrado) return new Response("Comprovante não encontrado.", { status: 404 });
    throw erro;
  }
}
