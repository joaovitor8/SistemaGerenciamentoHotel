// O que é: a tela de um relatório: filtro por período, tabela, totais, CSV e impressão.
// Onde é usado: rota /relatorios/[tipo] (reservas, ocupacao, movimentacoes, parcelas, turnos).

import Link from "next/link";
import { notFound } from "next/navigation";
import { formatarData } from "@/lib/datas";
import { ErroValidacao } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { BotaoImprimir } from "@/ui/imprimir";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { filtroDe, RELATORIOS, type Tabela as TabelaRelatorio } from "../tipos";

// O título da aba é o nome do relatório.
export async function generateMetadata({ params }: { params: Promise<{ tipo: string }> }) {
  return { title: RELATORIOS[(await params).tipo]?.titulo ?? "Relatório" };
}

// Carrega o relatório do período pedido. Período inválido vira aviso, não erro.
export default async function PaginaRelatorio({
  params,
  searchParams,
}: {
  params: Promise<{ tipo: string }>;
  searchParams: Promise<{ de?: string; ate?: string; situacao?: string }>;
}) {
  const { tipo } = await params;
  const relatorio = Object.hasOwn(RELATORIOS, tipo) ? RELATORIOS[tipo] : undefined;
  if (!relatorio) notFound();
  const ator = await obterAtor();
  if (!ator.permissoes.has(relatorio.permissao)) return <AcessoNegado />;
  const filtro = filtroDe(await searchParams);
  let tabela: TabelaRelatorio | null = null;
  let erro: string | null = null;
  try {
    tabela = await relatorio.carregar(ator, filtro);
  } catch (e) {
    if (!(e instanceof ErroValidacao)) throw e;
    erro = Object.values(e.campos)[0] ?? e.message;
  }
  const consulta = new URLSearchParams({ de: filtro.de, ate: filtro.ate, ...(filtro.situacao ? { situacao: filtro.situacao } : {}) });

  return (
    <>
      <CabecalhoPagina titulo={relatorio.titulo} descricao={relatorio.descricao}>
        <Link href="/relatorios" className="nao-imprimir text-sm underline">
          Todos os relatórios
        </Link>
      </CabecalhoPagina>
      <p className="mb-4 hidden text-sm print:block">
        Período: {formatarData(filtro.de)} a {formatarData(filtro.ate)}
      </p>

      <form method="get" className="nao-imprimir mb-6 flex flex-wrap items-end gap-3">
        <CampoForm rotulo="De" name="de" type="date" defaultValue={filtro.de} required />
        <CampoForm rotulo="Até" name="ate" type="date" defaultValue={filtro.ate} required />
        {relatorio.situacoes && (
          <CampoSelecao rotulo="Situação" name="situacao" defaultValue={filtro.situacao ?? ""}>
            <option value="">Todas</option>
            {relatorio.situacoes.map(([valor, nome]) => (
              <option key={valor} value={valor}>
                {nome}
              </option>
            ))}
          </CampoSelecao>
        )}
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded bg-pinho px-4 text-sm font-semibold text-white hover:bg-pinho-escuro sm:min-h-9"
        >
          Filtrar
        </button>
      </form>

      {erro ? (
        <p role="alert" className="text-perigo">
          {erro}
        </p>
      ) : (
        tabela && (
          <div className="space-y-4">
            <div className="nao-imprimir flex flex-wrap items-center gap-3">
              <a
                href={`/relatorios/${tipo}/csv?${consulta}`}
                className="inline-flex min-h-11 items-center rounded border border-linha bg-superficie px-4 text-sm font-semibold hover:bg-papel sm:min-h-9"
              >
                Exportar CSV
              </a>
              <BotaoImprimir />
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              {tabela.totais.map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="text-sm text-tinta-suave">{rotulo}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{valor}</dd>
                </div>
              ))}
            </dl>
            <Tabela>
              <thead>
                <tr>
                  {tabela.cabecalho.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabela.linhas.map((linha, i) => (
                  <tr key={i}>
                    {linha.map((celula, j) => (
                      <td key={j}>{celula}</td>
                    ))}
                  </tr>
                ))}
                {tabela.linhas.length === 0 && (
                  <tr>
                    <td colSpan={tabela.cabecalho.length} className="text-tinta-suave">
                      Nada no período.
                    </td>
                  </tr>
                )}
              </tbody>
            </Tabela>
          </div>
        )
      )}
    </>
  );
}
