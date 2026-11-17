// O que é: a lista e a busca de hóspedes.
// Onde é usado: rota /hospedes.

import Link from "next/link";
import { lerPagina } from "@/lib/campos";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { buscarHospedes, HOSPEDES_POR_PAGINA } from "@/modules/hospedes/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { Paginacao } from "@/ui/paginacao";

export const metadata = { title: "Hóspedes" };

// Busca por nome, CPF ou passaporte e lista os resultados.
export default async function PaginaHospedes({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hospedes.ver")) return <AcessoNegado />;
  const { q = "", pagina: textoPagina } = await searchParams;
  const pagina = lerPagina(textoPagina);
  const { itens, total } = await buscarHospedes(ator, { termo: q, pagina });
  return (
    <>
      <CabecalhoPagina titulo="Hóspedes" descricao="Busque por nome, CPF ou passaporte.">
        {ator.permissoes.has("hospedes.editar") && (
          <Link
            href="/hospedes/novo"
            className="inline-flex min-h-11 items-center rounded bg-pinho px-4 text-sm font-semibold text-white hover:bg-pinho-escuro sm:min-h-9"
          >
            Novo hóspede
          </Link>
        )}
      </CabecalhoPagina>

      <form className="mb-4 flex max-w-xl gap-2" role="search">
        <label htmlFor="busca" className="sr-only">
          Buscar hóspede
        </label>
        <input
          id="busca"
          name="q"
          defaultValue={q}
          aria-label="Buscar hóspede"
          placeholder="Nome, CPF ou passaporte"
          className="min-h-11 min-w-0 flex-1 rounded border border-linha bg-superficie px-3 text-base sm:min-h-9 sm:text-sm"
        />
        <button
          type="submit"
          className="min-h-11 rounded border border-linha bg-superficie px-4 text-sm font-semibold sm:min-h-9"
        >
          Buscar
        </button>
      </form>

      <Tabela>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Documento</th>
            <th>Telefone</th>
            <th>Cidade</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((h) => (
            <tr key={h.id}>
              <td>
                <Link href={`/hospedes/${h.id}`} className="font-medium underline-offset-2 hover:underline">
                  {h.nome}
                </Link>
              </td>
              <td>{h.cpf ?? h.passaporte ?? <span className="text-tinta-suave">Sem documento</span>}</td>
              <td>{h.telefone}</td>
              <td>{[h.cidade, h.uf].filter(Boolean).join(" - ")}</td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={4} className="text-tinta-suave">
                {q ? "Nenhum hóspede encontrado. Confira o que foi digitado." : "Nenhum hóspede cadastrado ainda."}
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      <Paginacao
        pagina={pagina}
        total={total}
        porPagina={HOSPEDES_POR_PAGINA}
        endereco={(p) => `/hospedes?${new URLSearchParams({ q, pagina: String(p) })}`}
      />
    </>
  );
}
