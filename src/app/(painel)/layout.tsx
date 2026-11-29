// O que é: a estrutura das telas internas.
// Onde é usado: o Next.js aplica em todas as rotas de (painel).

import { obterAtor } from "@/modules/acesso/sessao-next";
import { Casca } from "@/ui/casca";
import { FaixaDemo } from "@/ui/faixa-demo";
import { itensDoMenu } from "@/ui/menu";
import { sairAcao } from "./actions";

// Confere o login e monta o menu em volta da página.
export default async function LayoutPainel({
  children,
}: {
  children: React.ReactNode;
}) {
  const ator = await obterAtor();
  return (
    <>
      <FaixaDemo />
      <Casca
        itens={itensDoMenu(ator.permissoes)}
        nome={ator.nome}
        sair={sairAcao}
      >
        {children}
      </Casca>
    </>
  );
}
