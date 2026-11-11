// O que é: o formulário de troca de senha.
// Onde é usado: trocar-senha/page.tsx.

"use client";

import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { trocarSenhaAcao } from "./actions";

// Mostra os campos de senha atual e nova senha.
export function FormularioTrocaSenha() {
  const { resultado, enviando, form } = useFormulario(trocarSenhaAcao);
  return (
    <form {...form} className="space-y-4">
      <AvisoResultado resultado={resultado} />
      <CampoForm
        rotulo="Senha atual"
        name="atual"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
      />
      <CampoForm
        rotulo="Nova senha"
        name="nova"
        type="password"
        autoComplete="new-password"
        ajuda="Use ao menos 10 caracteres."
        erro={erroDoCampo(resultado, "nova")}
        required
      />
      <BotaoEnviar enviando={enviando} className="w-full">Trocar senha</BotaoEnviar>
    </form>
  );
}
