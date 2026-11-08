// O que é: a página do histórico de ações sensíveis.
// Onde é usado: rota /admin/auditoria.

import Link from "next/link";
import { lerPagina } from "@/lib/campos";
import { formatarDataHora } from "@/lib/datas";
import { listarAuditoria } from "@/modules/acesso/gestao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";

export const metadata = { title: "Auditoria" };

const POR_PAGINA = 50;

// Lista o histórico em páginas.
export default async function PaginaAuditoria({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("auditoria.ver")) return <AcessoNegado />;
  const pagina = lerPagina((await searchParams).pagina);
  const { itens, total } = await listarAuditoria(ator, { pagina });
  return (
    <>
      <CabecalhoPagina titulo="Auditoria" descricao="Ações sensíveis, da mais recente para a mais antiga." />
      <Tabela>
        <thead>
          <tr>
            <th>Quando</th>
            <th>Quem</th>
            <th>Ação</th>
            <th>Alvo</th>
            <th>Detalhes</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((i) => (
            <tr key={i.id}>
              <td className="whitespace-nowrap">{formatarDataHora(i.criadoEm)}</td>
              <td>{i.usuario ?? "Sistema"}</td>
              <td>{i.acao}</td>
              <td>{i.alvo ?? `${i.entidade} ${i.entidadeId.slice(0, 8)}`}</td>
              <td>
                {(i.antes != null || i.depois != null) && (
                  <details>
                    <summary className="cursor-pointer">Ver valores</summary>
                    <pre className="mt-1 max-w-md overflow-x-auto text-xs">
                      {JSON.stringify({ antes: i.antes, depois: i.depois }, null, 2)}
                    </pre>
                  </details>
                )}
              </td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={5} className="text-tinta-suave">
                Nenhuma ação registrada ainda.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      <nav aria-label="Páginas" className="mt-4 flex gap-4 text-sm">
        {pagina > 1 && (
          <Link className="underline" href={`/admin/auditoria?pagina=${pagina - 1}`}>
            Página anterior
          </Link>
        )}
        {pagina * POR_PAGINA < total && (
          <Link className="underline" href={`/admin/auditoria?pagina=${pagina + 1}`}>
            Próxima página
          </Link>
        )}
      </nav>
    </>
  );
}
