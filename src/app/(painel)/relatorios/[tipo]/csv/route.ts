// O que é: baixa um relatório em CSV, com o mesmo filtro da tela.
// Onde é usado: botão "Exportar CSV" em relatorios/[tipo]/page.tsx.

import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { gerarCSV } from "@/modules/relatorios/csv";
import { filtroDe, RELATORIOS } from "../../tipos";

// Confere login e permissão e devolve o arquivo para download.
export async function GET(requisicao: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  const relatorio = Object.hasOwn(RELATORIOS, tipo) ? RELATORIOS[tipo] : undefined;
  if (!relatorio) return new Response("Relatório não encontrado.", { status: 404 });
  const ator = await obterAtor();
  const url = new URL(requisicao.url);
  const filtro = filtroDe({
    de: url.searchParams.get("de") ?? undefined,
    ate: url.searchParams.get("ate") ?? undefined,
    situacao: url.searchParams.get("situacao") ?? undefined,
  });
  try {
    const { cabecalho, linhas } = await relatorio.carregar(ator, filtro);
    const csv = gerarCSV(
      cabecalho.map((titulo, i) => ({ titulo, valor: (l: string[]) => l[i] })),
      linhas,
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${tipo}-${filtro.de}-a-${filtro.ate}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (erro) {
    if (erro instanceof ErroPermissao) return new Response("Acesso negado.", { status: 403 });
    if (erro instanceof ErroValidacao) return new Response("Período inválido.", { status: 400 });
    throw erro;
  }
}
