// O que é: a tela de LGPD: hóspedes que passaram do prazo de guarda e podem ser anonimizados.
// Onde é usado: rota /admin/lgpd, pelo menu.

import Link from "next/link";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { obterHotel } from "@/modules/hotel/service";
import { listarElegiveisAnonimizacao } from "@/modules/lgpd/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { Anonimizar } from "./formulario";

export const metadata = { title: "LGPD" };

// Lista os elegíveis. Nada é anonimizado sozinho: cada um passa por confirmação.
export default async function PaginaLgpd() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hospedes.anonimizar")) return <AcessoNegado />;
  const [elegiveis, hotel] = await Promise.all([listarElegiveisAnonimizacao(ator), obterHotel(db)]);
  return (
    <>
      <CabecalhoPagina
        titulo="LGPD"
        descricao={`Hóspedes cuja última saída passou do prazo de guarda de ${hotel.prazoGuardaAnos} anos. Para exportar ou anonimizar a pedido, use a ficha do hóspede.`}
      />
      <Tabela>
        <thead>
          <tr>
            <th>Hóspede</th>
            <th>Última saída</th>
            <th>Ação</th>
          </tr>
        </thead>
        <tbody>
          {elegiveis.map((h) => (
            <tr key={h.id}>
              <td>
                <Link href={`/hospedes/${h.id}`} className="underline-offset-2 hover:underline">
                  {h.nome}
                </Link>
              </td>
              <td>{h.ultimaSaida ? formatarData(h.ultimaSaida) : "Nunca se hospedou"}</td>
              <td>
                <Anonimizar hospedeId={h.id} />
              </td>
            </tr>
          ))}
          {elegiveis.length === 0 && (
            <tr>
              <td colSpan={3} className="text-tinta-suave">
                Nenhum hóspede passou do prazo de guarda.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
    </>
  );
}
