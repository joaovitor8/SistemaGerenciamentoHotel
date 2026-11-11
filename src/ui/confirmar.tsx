// O que é: pede confirmação antes de uma ação destrutiva.
// Onde é usado: telas de usuários e de perfis.

"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState, type RefObject } from "react";
import { Botao } from "./botao";

// Mostra o botão e abre uma janela para confirmar o envio.
export function Confirmar({
  rotulo,
  titulo,
  descricao,
  formulario,
  enviando,
  variante = "perigo",
}: {
  rotulo: string;
  titulo: string;
  descricao: string;
  formulario: RefObject<HTMLFormElement | null>;
  enviando?: boolean;
  variante?: "primario" | "perigo";
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog.Root open={aberto} onOpenChange={setAberto}>
      <Dialog.Trigger asChild>
        <Botao variante={variante} disabled={enviando}>
          {rotulo}
        </Botao>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded bg-superficie p-5">
          <Dialog.Title className="text-lg font-semibold">{titulo}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-tinta-suave">{descricao}</Dialog.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Botao variante="secundario">Cancelar</Botao>
            </Dialog.Close>
            <Botao
              variante={variante}
              onClick={() => {
                setAberto(false);
                formulario.current?.requestSubmit();
              }}
            >
              {rotulo}
            </Botao>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
