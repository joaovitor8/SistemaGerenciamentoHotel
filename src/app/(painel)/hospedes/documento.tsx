// O que é: o botão que mostra o documento completo do hóspede.
// Onde é usado: hospedes/[id]/page.tsx, só para quem tem a permissão.

"use client";

import { AvisoResultado } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { useFormulario } from "@/ui/formulario";
import { verDocumentoAcao } from "./actions";

// Pede o documento completo. A consulta fica registrada na auditoria.
export function VerDocumento({ hospedeId }: { hospedeId: string }) {
  const { resultado, enviando, form } = useFormulario(verDocumentoAcao);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="id" value={hospedeId} />
      {resultado?.ok ? (
        <p className="text-sm">
          {resultado.dados.cpf && <>CPF: <strong>{resultado.dados.cpf}</strong> </>}
          {resultado.dados.passaporte && <>Passaporte: <strong>{resultado.dados.passaporte}</strong></>}
        </p>
      ) : (
        <BotaoEnviar variante="secundario" enviando={enviando}>
          Ver documento
        </BotaoEnviar>
      )}
      <AvisoResultado resultado={resultado} />
    </form>
  );
}
