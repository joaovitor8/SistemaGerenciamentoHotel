import { listarPerfis } from "@/modules/acesso/gestao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { CartaoPerfil, NovoPerfil } from "./formularios";

export const metadata = { title: "Perfis" };

export default async function PaginaPerfis() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("perfis.gerenciar")) return <AcessoNegado />;
  const perfis = await listarPerfis(ator);
  return (
    <>
      <CabecalhoPagina titulo="Perfis" descricao="O que cada grupo de pessoas pode fazer no sistema." />
      <div className="mb-6">
        <NovoPerfil />
      </div>
      {perfis.map((p) => (
        <CartaoPerfil key={p.id} perfil={p} />
      ))}
    </>
  );
}
