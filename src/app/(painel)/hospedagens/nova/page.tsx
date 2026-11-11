// O que é: a página de chegada sem reserva.
// Onde é usado: rota /hospedagens/nova, aberta pelo botão do painel de quartos.

import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { painelQuartos } from "@/modules/hospedagens/service";
import { listarQuartos } from "@/modules/quartos/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { FormularioChegada } from "./formulario";

export const metadata = { title: "Chegada sem reserva" };

// Confere as permissões e oferece só os quartos disponíveis agora.
export default async function PaginaChegada({ searchParams }: { searchParams: Promise<{ quarto?: string }> }) {
  const ator = await obterAtor();
  const pode = (p: Parameters<typeof ator.permissoes.has>[0]) => ator.permissoes.has(p);
  if (!pode("reservas.criar") || !pode("hospedagens.checkin") || !pode("quartos.ver")) return <AcessoNegado />;
  const { quarto } = await searchParams;
  const disponiveis = new Set((await painelQuartos(ator)).filter((q) => q.status === "disponivel").map((q) => q.quartoId));
  const quartos = (await listarQuartos(ator)).filter((q) => q.ativo && q.categoriaAtiva && disponiveis.has(q.id));
  return (
    <>
      <CabecalhoPagina titulo="Chegada sem reserva" descricao="Cria a reserva para hoje e já faz o check-in." />
      <FormularioChegada
        quartos={quartos}
        quartoInicial={quartos.some((q) => q.id === quarto) ? quarto : undefined}
        saidaInicial={adicionarDias(hojeBrasil(), 1)}
        podeCriarHospede={pode("hospedes.editar")}
      />
    </>
  );
}
