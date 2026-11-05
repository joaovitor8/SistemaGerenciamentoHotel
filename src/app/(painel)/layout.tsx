import { obterAtor } from "@/modules/acesso/sessao-next";
import { Casca } from "@/ui/casca";
import { itensDoMenu } from "@/ui/menu";
import { sairAcao } from "./actions";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const ator = await obterAtor();
  return (
    <Casca itens={itensDoMenu(ator.permissoes)} nome={ator.nome} sair={sairAcao}>
      {children}
    </Casca>
  );
}
