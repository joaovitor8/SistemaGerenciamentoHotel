"use client";

import { AvisoResultado } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { entrarAcao } from "./actions";

export function FormularioLogin() {
  const { resultado, enviando, form } = useFormulario(entrarAcao);
  return (
    <form {...form} className="space-y-4">
      <AvisoResultado resultado={resultado} />
      <CampoForm rotulo="E-mail" name="email" type="email" autoComplete="username" required autoFocus />
      <CampoForm rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      <BotaoEnviar enviando={enviando} className="w-full">Entrar</BotaoEnviar>
    </form>
  );
}
