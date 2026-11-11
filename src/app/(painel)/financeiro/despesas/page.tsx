// O que é: a página de despesas do hotel.
// Onde é usado: rota /financeiro/despesas.

import { lerPagina } from "@/lib/campos";
import { formatarData, hojeBrasil } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { DESPESAS_POR_PAGINA, listarCategoriasDespesa, listarDespesas } from "@/modules/caixa/despesas";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { Paginacao } from "@/ui/paginacao";
import { NovaCategoria, NovaDespesa, PagarDespesa } from "./formularios";

export const metadata = { title: "Despesas" };

// Lista as despesas e oferece o cadastro de novas.
export default async function PaginaDespesas({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("despesas.gerenciar")) return <AcessoNegado />;
  const pagina = lerPagina((await searchParams).pagina);
  const [categorias, { itens, total }] = await Promise.all([
    listarCategoriasDespesa(ator),
    listarDespesas(ator, { pagina }),
  ]);
  return (
    <>
      <CabecalhoPagina titulo="Despesas" />
      <section className="mb-8 space-y-4">
        {categorias.length > 0 ? (
          <NovaDespesa categorias={categorias} hoje={hojeBrasil()} />
        ) : (
          <p className="text-tinta-suave">Crie uma categoria antes de registrar despesas.</p>
        )}
        <NovaCategoria />
      </section>
      <Tabela>
        <thead>
          <tr>
            <th>Data</th>
            <th>Descrição</th>
            <th>Categoria</th>
            <th>Valor</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((d) => (
            <tr key={d.id}>
              <td>{formatarData(d.data)}</td>
              <td>{d.descricao}</td>
              <td>{d.categoria}</td>
              <td>{formatarBRL(d.valor)}</td>
              <td>{d.situacao === "paga" ? (d.doCaixa ? "Paga com o caixa" : "Paga") : "A pagar"}</td>
              <td>{d.situacao === "a_pagar" && <PagarDespesa id={d.id} />}</td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={6} className="text-tinta-suave">
                Nenhuma despesa registrada.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      <Paginacao pagina={pagina} total={total} porPagina={DESPESAS_POR_PAGINA} endereco={(p) => `/financeiro/despesas?pagina=${p}`} />
    </>
  );
}
