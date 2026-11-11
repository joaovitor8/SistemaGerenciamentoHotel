// O que é: a página de categorias de quarto.
// Onde é usado: rota /admin/categorias.

import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarCategorias } from "@/modules/quartos/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { FormularioCategoria, LinhaCategoria } from "./formularios";

export const metadata = { title: "Categorias" };

// Confere a permissão e lista as categorias.
export default async function PaginaCategorias() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("quartos.configurar")) return <AcessoNegado />;
  const categorias = await listarCategorias(ator);
  return (
    <>
      <CabecalhoPagina
        titulo="Categorias"
        descricao="Tipos de quarto, com a capacidade e a diária fora das temporadas."
      />
      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">Nova categoria</h2>
        <FormularioCategoria />
      </section>
      <Tabela>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Capacidade</th>
            <th>Diária base</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {categorias.map((c) => (
            <LinhaCategoria key={c.id} categoria={c} />
          ))}
          {categorias.length === 0 && (
            <tr>
              <td colSpan={5} className="text-tinta-suave">
                Nenhuma categoria ainda. Crie a primeira acima.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
    </>
  );
}
