// O que é: a página das parcelas do cartão a receber da operadora.
// Onde é usado: rota /financeiro/parcelas.

import Link from "next/link";
import { lerPagina } from "@/lib/campos";
import { hojeBrasil } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarParcelas, PARCELAS_POR_PAGINA } from "@/modules/cobranca/pagamentos";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { Paginacao } from "@/ui/paginacao";
import { TabelaParcelas } from "./formulario";

export const metadata = { title: "Parcelas" };

const FILTROS = [
  ["pendente", "A receber"],
  ["recebida", "Recebidas"],
  ["cancelada", "Canceladas"],
] as const;

// Lista as parcelas por situação, começando pelas a receber.
export default async function PaginaParcelas({
  searchParams,
}: {
  searchParams: Promise<{ situacao?: string; pagina?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("parcelas.baixar") && !ator.permissoes.has("relatorios.financeiros")) return <AcessoNegado />;
  const params = await searchParams;
  const situacao = FILTROS.find(([v]) => v === params.situacao)?.[0] ?? "pendente";
  const pagina = lerPagina(params.pagina);
  const { itens, total } = await listarParcelas(ator, { situacao, pagina });
  return (
    <>
      <CabecalhoPagina titulo="Parcelas do cartão" descricao="O que a operadora ainda vai repassar ao hotel." />
      <nav aria-label="Situação" className="mb-4 flex gap-4 text-sm">
        {FILTROS.map(([valor, nome]) => (
          <Link
            key={valor}
            href={`/financeiro/parcelas?situacao=${valor}`}
            aria-current={valor === situacao ? "page" : undefined}
            className={valor === situacao ? "font-semibold underline" : "underline-offset-2 hover:underline"}
          >
            {nome}
          </Link>
        ))}
      </nav>
      <TabelaParcelas parcelas={itens} hoje={hojeBrasil()} podeBaixar={ator.permissoes.has("parcelas.baixar")} />
      <Paginacao
        pagina={pagina}
        total={total}
        porPagina={PARCELAS_POR_PAGINA}
        endereco={(p) => `/financeiro/parcelas?situacao=${situacao}&pagina=${p}`}
      />
    </>
  );
}
