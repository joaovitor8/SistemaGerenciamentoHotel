// O que é: a página dos dados do hotel.
// Onde é usado: rota /admin/hotel.

import { obterAtor } from "@/modules/acesso/sessao-next";
import { obterHotel } from "@/modules/hotel/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { FormularioHotel } from "./formulario";

export const metadata = { title: "Dados do hotel" };

// Confere a permissão e mostra o formulário.
export default async function PaginaHotel() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hotel.configurar")) return <AcessoNegado />;
  return (
    <>
      <CabecalhoPagina titulo="Dados do hotel" descricao="Aparecem nos comprovantes e na página do hóspede." />
      <FormularioHotel hotel={await obterHotel()} />
    </>
  );
}
