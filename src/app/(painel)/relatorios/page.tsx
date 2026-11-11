// O que é: a lista dos relatórios que o perfil pode ver.
// Onde é usado: rota /relatorios, pelo menu.

import Link from "next/link";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { RELATORIOS } from "./tipos";

export const metadata = { title: "Relatórios" };

// Um link por relatório liberado.
export default async function PaginaRelatorios() {
  const ator = await obterAtor();
  const liberados = Object.entries(RELATORIOS).filter(([, r]) => ator.permissoes.has(r.permissao));
  if (liberados.length === 0) return <AcessoNegado />;
  return (
    <>
      <CabecalhoPagina titulo="Relatórios" descricao="Todos têm filtro por período, exportação em CSV e versão para impressão." />
      <ul className="max-w-2xl divide-y divide-linha border-y border-linha">
        {liberados.map(([tipo, r]) => (
          <li key={tipo}>
            <Link href={`/relatorios/${tipo}`} className="block py-3 hover:underline">
              <span className="font-semibold">{r.titulo}</span>
              <span className="block text-sm text-tinta-suave">{r.descricao}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
