// O que é: o botão de anonimizar um hóspede, com confirmação.
// Onde é usado: admin/lgpd/page.tsx e a ficha do hóspede (hospedes/[id]).

"use client";

import { AvisoResultado } from "@/ui/aviso";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { anonimizarAcao } from "./actions";

// Pede confirmação, porque não dá para desfazer.
export function Anonimizar({ hospedeId }: { hospedeId: string }) {
  const { resultado, enviando, form } = useFormulario(anonimizarAcao);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="hospedeId" value={hospedeId} />
      <AvisoResultado resultado={resultado} />
      <Confirmar
        rotulo="Anonimizar"
        titulo="Anonimizar este hóspede?"
        descricao="Nome, documentos, contatos, acompanhantes e observações são apagados para sempre. Os valores financeiros continuam nos relatórios. Não dá para desfazer."
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}
