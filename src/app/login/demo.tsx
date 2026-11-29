// O que é: os botões "Entrar como ..." do modo demonstração.
// Onde é usado: login/page.tsx, só quando DEMO=1.

"use client";

import { AvisoResultado } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { useFormulario } from "@/ui/formulario";
import { entrarDemoAcao } from "./actions";

// Um botão por conta: cada um é um formulário próprio, para mostrar o próprio aviso de erro.
function EntrarComo({ perfil, email, voltar }: { perfil: string; email: string; voltar: string }) {
  const { resultado, enviando, form } = useFormulario(entrarDemoAcao);
  return (
    <form {...form}>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="voltar" value={voltar} />
      <BotaoEnviar variante="secundario" enviando={enviando} className="w-full">
        Entrar como {perfil}
      </BotaoEnviar>
      <AvisoResultado resultado={resultado} />
    </form>
  );
}

// Lista as contas de demonstração para o visitante escolher o perfil.
export function EntrarDemonstracao({
  contas,
  voltar,
}: {
  contas: readonly { perfil: string; email: string }[];
  voltar: string;
}) {
  return (
    <section aria-labelledby="titulo-demo" className="mb-6 space-y-3 border-b border-linha pb-6">
      <h2 id="titulo-demo" className="font-semibold">
        Experimente sem cadastro
      </h2>
      <p className="text-sm text-tinta-suave">Escolha um perfil para ver o sistema como cada pessoa da equipe vê.</p>
      <div className="grid grid-cols-2 gap-2">
        {contas.map((c) => (
          <EntrarComo key={c.email} perfil={c.perfil} email={c.email} voltar={voltar} />
        ))}
      </div>
    </section>
  );
}
