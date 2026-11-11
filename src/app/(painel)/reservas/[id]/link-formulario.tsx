// O que é: o botão de revogar o link do hóspede, com confirmação.
// Onde é usado: reservas/[id]/link-hospede.tsx.

"use client";

import { AvisoResultado } from "@/ui/aviso";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { revogarLinkAcao } from "./link-actions";

// Revoga o link atual. Um novo é gerado na próxima vez que a ficha abrir.
export function RevogarLink({ reservaId }: { reservaId: string }) {
  const { resultado, enviando, form } = useFormulario(revogarLinkAcao);
  return (
    <form {...form}>
      <input type="hidden" name="reservaId" value={reservaId} />
      <AvisoResultado resultado={resultado} />
      <Confirmar
        rotulo="Revogar link"
        titulo="Revogar o link do hóspede?"
        descricao="O endereço atual para de funcionar na hora, inclusive o QR do comprovante já impresso. Um novo link é criado."
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}
