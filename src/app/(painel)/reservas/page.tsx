// O que é: a lista de reservas com filtros.
// Onde é usado: rota /reservas.

import Link from "next/link";
import { lerPagina } from "@/lib/campos";
import { formatarData } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { NOMES_SITUACAO, type SituacaoReserva } from "@/modules/reservas/rules";
import { listarReservas, RESERVAS_POR_PAGINA } from "@/modules/reservas/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { Paginacao } from "@/ui/paginacao";

export const metadata = { title: "Reservas" };

const SITUACOES = Object.keys(NOMES_SITUACAO) as SituacaoReserva[];

// Lista as reservas, da entrada mais recente para a mais antiga.
export default async function PaginaReservas({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; situacao?: string; pagina?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("reservas.ver")) return <AcessoNegado />;
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const situacao = SITUACOES.find((s) => s === params.situacao);
  const pagina = lerPagina(params.pagina);
  const { itens, total } = await listarReservas(ator, { termo: q, situacao, pagina });
  return (
    <>
      <CabecalhoPagina titulo="Reservas">
        {ator.permissoes.has("reservas.criar") && (
          <Link
            href="/reservas/nova"
            className="inline-flex min-h-11 items-center rounded bg-pinho px-4 text-sm font-semibold text-white hover:bg-pinho-escuro sm:min-h-9"
          >
            Nova reserva
          </Link>
        )}
      </CabecalhoPagina>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <div className="min-w-48 flex-1">
          <label htmlFor="busca" className="block text-sm font-medium">
            Hóspede ou quarto
          </label>
          <input
            id="busca"
            name="q"
            defaultValue={q}
            className="mt-1 block min-h-11 w-full rounded border border-linha bg-superficie px-3 text-base sm:min-h-9 sm:text-sm"
          />
        </div>
        <div>
          <label htmlFor="situacao" className="block text-sm font-medium">
            Situação
          </label>
          <select
            id="situacao"
            name="situacao"
            defaultValue={situacao ?? ""}
            className="mt-1 block min-h-11 rounded border border-linha bg-superficie px-2 text-sm sm:min-h-9"
          >
            <option value="">Todas</option>
            {SITUACOES.map((s) => (
              <option key={s} value={s}>
                {NOMES_SITUACAO[s]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded border border-linha bg-superficie px-4 text-sm font-semibold sm:min-h-9">
          Filtrar
        </button>
      </form>
      <Tabela>
        <thead>
          <tr>
            <th>Titular</th>
            <th>Quarto</th>
            <th>Entrada</th>
            <th>Saída</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/reservas/${r.id}`} className="font-medium underline-offset-2 hover:underline">
                  {r.titular}
                </Link>
              </td>
              <td>{r.quarto}</td>
              <td>{formatarData(r.entrada)}</td>
              <td>{formatarData(r.saida)}</td>
              <td>{NOMES_SITUACAO[r.situacao]}</td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={5} className="text-tinta-suave">
                Nenhuma reserva encontrada.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      <Paginacao
        pagina={pagina}
        total={total}
        porPagina={RESERVAS_POR_PAGINA}
        endereco={(p) => `/reservas?${new URLSearchParams({ q, situacao: situacao ?? "", pagina: String(p) })}`}
      />
    </>
  );
}
