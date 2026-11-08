// O que é: a página de cadastro de hóspede.
// Onde é usado: rota /hospedes/novo.

import { obterAtor } from "@/modules/acesso/sessao-next";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { FormularioHospede } from "../formulario";

export const metadata = { title: "Novo hóspede" };

// Confere a permissão e mostra o formulário vazio.
export default async function PaginaNovoHospede() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hospedes.editar")) return <AcessoNegado />;
  return (
    <>
      <CabecalhoPagina
        titulo="Novo hóspede"
        descricao="Só o nome e a nacionalidade são obrigatórios agora. O documento é pedido no check-in."
      />
      <FormularioHospede />
    </>
  );
}
