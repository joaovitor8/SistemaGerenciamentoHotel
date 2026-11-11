// O que é: o endereço do QR Code da porta do quarto, para a equipe.
// Onde é usado: rota /q/[codigo], impressa pela folha de QR Codes dos quartos.

import Link from "next/link";
import { redirect } from "next/navigation";
import { ErroNaoEncontrado, ErroPermissao } from "@/lib/erros";
import { obterAtorOpcional } from "@/modules/acesso/sessao-next";
import { obterQuartoPorCodigo } from "@/modules/quartos/service";

// Sem login vai à entrada (sem revelar nada); logado, abre a ficha do quarto no painel.
export default async function PaginaQrQuarto({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const ator = await obterAtorOpcional();
  if (!ator) redirect(`/login?voltar=${encodeURIComponent(`/q/${codigo}`)}`);
  let quartoId: string;
  try {
    quartoId = (await obterQuartoPorCodigo(ator, codigo)).id;
  } catch (erro) {
    if (!(erro instanceof ErroNaoEncontrado) && !(erro instanceof ErroPermissao)) throw erro;
    return (
      <main className="mx-auto max-w-lg space-y-3 px-4 py-8">
        <h1 className="text-2xl font-semibold">
          {erro instanceof ErroPermissao ? "Acesso negado" : "Quarto não encontrado"}
        </h1>
        <p>
          <Link href="/" className="underline">
            Voltar ao início
          </Link>
        </p>
      </main>
    );
  }
  redirect(`/quartos?quarto=${quartoId}`);
}
