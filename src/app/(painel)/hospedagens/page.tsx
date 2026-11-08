// O que é: a lista de hospedagens, abertas ou todas.
// Onde é usado: rota /hospedagens.

import Link from "next/link";
import { lerPagina } from "@/lib/campos";
import { formatarData } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { HOSPEDAGENS_POR_PAGINA, listarHospedagens } from "@/modules/hospedagens/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { Paginacao } from "@/ui/paginacao";

export const metadata = { title: "Hospedagens" };

// Lista quem está hospedado agora ou, com o filtro, também as encerradas.
export default async function PaginaHospedagens({
  searchParams,
}: {
  searchParams: Promise<{ todas?: string; pagina?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hospedagens.ver")) return <AcessoNegado />;
  const params = await searchParams;
  const todas = params.todas === "1";
  const pagina = lerPagina(params.pagina);
  const { itens, total } = await listarHospedagens(ator, { ativas: !todas, pagina });
  return (
    <>
      <CabecalhoPagina titulo="Hospedagens" descricao={todas ? "Todas as hospedagens." : "Hóspedes no hotel agora."}>
        <Link href={todas ? "/hospedagens" : "/hospedagens?todas=1"} className="text-sm underline">
          {todas ? "Mostrar só as abertas" : "Mostrar também as encerradas"}
        </Link>
      </CabecalhoPagina>
      <Tabela>
        <thead>
          <tr>
            <th>Quarto</th>
            <th>Hóspede</th>
            <th>Entrada</th>
            <th>Saída prevista</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((h) => (
            <tr key={h.hospedagemId}>
              <td className="font-medium">{h.quarto}</td>
              <td>
                <Link href={`/reservas/${h.reservaId}`} className="underline-offset-2 hover:underline">
                  {h.hospede}
                </Link>
              </td>
              <td>{formatarData(h.entrada)}</td>
              <td>{formatarData(h.saida)}</td>
              <td>{h.checkoutEm ? "Encerrada" : "No hotel"}</td>
            </tr>
          ))}
          {itens.length === 0 && (
            <tr>
              <td colSpan={5} className="text-tinta-suave">
                {todas ? "Nenhuma hospedagem registrada." : "Nenhum hóspede no hotel agora."}
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      <Paginacao
        pagina={pagina}
        total={total}
        porPagina={HOSPEDAGENS_POR_PAGINA}
        endereco={(p) => `/hospedagens?${new URLSearchParams({ ...(todas ? { todas: "1" } : {}), pagina: String(p) })}`}
      />
    </>
  );
}
