// O que é: a página inicial após o login.
// Onde é usado: rota /.

import Link from "next/link";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { itensDoMenu } from "@/ui/menu";
import { CabecalhoPagina } from "@/ui/pagina";

// Mostra uma saudação e os atalhos do perfil.
export default async function PaginaInicial() {
  const ator = await obterAtor();
  const itens = itensDoMenu(ator.permissoes);
  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${ator.nome}`} />
      {itens.length === 0 ? (
        <p className="text-tinta-suave">
          Seu perfil ainda não tem áreas liberadas. Peça ao administrador para ajustar suas permissões.
        </p>
      ) : (
        <ul className="max-w-sm divide-y divide-linha border-y border-linha">
          {itens.map((item) => (
            <li key={item.rota}>
              <Link href={item.rota} className="flex min-h-11 items-center hover:underline">
                {item.titulo}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
