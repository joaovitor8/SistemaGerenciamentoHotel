// O que é: a página de cadastro de quartos.
// Onde é usado: rota /admin/quartos.

import Link from "next/link";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarCategorias, listarQuartos } from "@/modules/quartos/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { FormularioQuarto, LinhaQuarto } from "./formularios";

export const metadata = { title: "Quartos" };

// Confere a permissão e lista os quartos.
export default async function PaginaQuartos() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("quartos.configurar")) return <AcessoNegado />;
  const [quartos, categorias] = await Promise.all([listarQuartos(ator), listarCategorias(ator)]);
  const opcoes = categorias.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome }));
  return (
    <>
      <CabecalhoPagina titulo="Quartos" descricao="Os quartos do hotel e a categoria de cada um.">
        <Link href="/admin/quartos/qrcodes" className="text-sm underline">
          Imprimir QR Codes das portas
        </Link>
      </CabecalhoPagina>
      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">Novo quarto</h2>
        {opcoes.length === 0 ? (
          <p className="text-tinta-suave">
            Antes de cadastrar quartos,{" "}
            <Link href="/admin/categorias" className="font-semibold underline">
              crie uma categoria
            </Link>
            .
          </p>
        ) : (
          <FormularioQuarto categorias={opcoes} />
        )}
      </section>
      <Tabela>
        <thead>
          <tr>
            <th>Número</th>
            <th>Categoria</th>
            <th>Limpeza</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {quartos.map((q) => (
            <LinhaQuarto
              key={q.id}
              quarto={q}
              categorias={opcoes.some((c) => c.id === q.categoriaId) ? opcoes : [...opcoes, { id: q.categoriaId, nome: q.categoria }]}
            />
          ))}
          {quartos.length === 0 && (
            <tr>
              <td colSpan={5} className="text-tinta-suave">
                Nenhum quarto cadastrado ainda.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
    </>
  );
}
