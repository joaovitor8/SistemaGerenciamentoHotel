// O que é: baixa em JSON tudo o que o hotel guarda de um hóspede (pedido do titular, LGPD).
// Onde é usado: link "Exportar dados" na ficha do hóspede.

import { ErroNaoEncontrado, ErroPermissao } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { exportarHospede } from "@/modules/lgpd/service";

// Confere login e permissão e devolve o arquivo. A exportação fica na auditoria.
export async function GET(_requisicao: Request, { params }: { params: Promise<{ id: string }> }) {
  const ator = await obterAtor();
  try {
    const { id } = await params;
    const dados = await exportarHospede(ator, id);
    return new Response(JSON.stringify(dados, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="hospede-${id}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (erro) {
    if (erro instanceof ErroPermissao) return new Response("Acesso negado.", { status: 403 });
    if (erro instanceof ErroNaoEncontrado) return new Response("Hóspede não encontrado.", { status: 404 });
    throw erro;
  }
}
