// O que é: a página de tarifas: diárias base e temporadas.
// Onde é usado: rota /admin/tarifas.

import Link from "next/link";
import { formatarBRL } from "@/lib/dinheiro";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarCategorias } from "@/modules/quartos/service";
import { listarTemporadas } from "@/modules/tarifas/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { FormularioTemporada, LinhaTemporada } from "./formularios";

export const metadata = { title: "Tarifas" };

// Mostra as diárias. Quem pode alterar também vê os formulários.
export default async function PaginaTarifas() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("tarifas.ver") && !ator.permissoes.has("tarifas.configurar"))
    return <AcessoNegado />;
  const podeEditar = ator.permissoes.has("tarifas.configurar");
  const [categorias, temporadas] = await Promise.all([listarCategorias(ator), listarTemporadas(ator)]);
  const ativas = categorias.filter((c) => c.ativa);
  const opcoes = categorias.map((c) => ({ id: c.id, nome: c.nome, valorBase: c.valorBase }));
  return (
    <>
      <CabecalhoPagina
        titulo="Tarifas"
        descricao="A diária usa o valor da temporada quando houver um para a categoria, e a diária base nos outros dias."
      />

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">Diárias base</h2>
        <Tabela>
          <thead>
            <tr>
              <th>Categoria</th>
              <th>Capacidade</th>
              <th>Diária base</th>
            </tr>
          </thead>
          <tbody>
            {ativas.map((c) => (
              <tr key={c.id}>
                <td>{c.nome}</td>
                <td>{c.capacidade}</td>
                <td>{formatarBRL(c.valorBase)}</td>
              </tr>
            ))}
            {ativas.length === 0 && (
              <tr>
                <td colSpan={3} className="text-tinta-suave">
                  Nenhuma categoria ativa.
                </td>
              </tr>
            )}
          </tbody>
        </Tabela>
        {ator.permissoes.has("quartos.configurar") && (
          <p className="mt-2 text-sm">
            <Link href="/admin/categorias" className="underline">
              Alterar diárias base
            </Link>
          </p>
        )}
      </section>

      {podeEditar && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">Nova temporada</h2>
          <FormularioTemporada categorias={ativas.map((c) => ({ id: c.id, nome: c.nome, valorBase: c.valorBase }))} />
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Temporadas</h2>
        <Tabela>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Período</th>
              <th>Diárias</th>
              {podeEditar && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {temporadas.map((t) => (
              <LinhaTemporada key={t.id} temporada={t} categorias={opcoes} podeEditar={podeEditar} />
            ))}
            {temporadas.length === 0 && (
              <tr>
                <td colSpan={podeEditar ? 4 : 3} className="text-tinta-suave">
                  Nenhuma temporada. Todas as noites usam a diária base.
                </td>
              </tr>
            )}
          </tbody>
        </Tabela>
      </section>
    </>
  );
}
