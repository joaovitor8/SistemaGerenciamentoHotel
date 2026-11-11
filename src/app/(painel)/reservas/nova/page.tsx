// O que é: a página de nova reserva.
// Onde é usado: rota /reservas/nova, aberta pelo mapa (com quarto e data) ou pela lista.

import { adicionarDias, ehDataValida, hojeBrasil } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarQuartos } from "@/modules/quartos/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { FormularioReserva } from "./formulario";

export const metadata = { title: "Nova reserva" };

// Confere a permissão e preenche quarto e datas vindos do mapa.
export default async function PaginaNovaReserva({
  searchParams,
}: {
  searchParams: Promise<{ quarto?: string; entrada?: string }>;
}) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("reservas.criar") || !ator.permissoes.has("quartos.ver")) return <AcessoNegado />;
  const { quarto, entrada } = await searchParams;
  const hoje = hojeBrasil();
  const entradaInicial = entrada && ehDataValida(entrada) && entrada >= hoje ? entrada : hoje;
  const quartos = (await listarQuartos(ator)).filter((q) => q.ativo && q.categoriaAtiva);
  return (
    <>
      <CabecalhoPagina titulo="Nova reserva" />
      <FormularioReserva
        quartos={quartos}
        quartoInicial={quartos.some((q) => q.id === quarto) ? quarto : undefined}
        entradaInicial={entradaInicial}
        saidaInicial={adicionarDias(entradaInicial, 1)}
        podeCriarHospede={ator.permissoes.has("hospedes.editar")}
      />
    </>
  );
}
