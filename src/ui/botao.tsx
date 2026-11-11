// O que é: os botões do sistema.
// Onde é usado: formulários em src/app, src/ui/confirmar.tsx e a página de erro do painel.

"use client";

import type { ButtonHTMLAttributes } from "react";

type Variante = "primario" | "secundario" | "perigo";

const ESTILOS: Record<Variante, string> = {
  primario: "bg-pinho text-white hover:bg-pinho-escuro",
  secundario: "bg-superficie text-tinta border border-linha hover:border-tinta-suave",
  perigo: "bg-superficie text-perigo border border-perigo/40 hover:border-perigo",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante };

// Botão comum, nas variantes primário, secundário e perigo.
export function Botao({ variante = "primario", className = "", ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-11 items-center justify-center rounded px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-9 ${ESTILOS[variante]} ${className}`}
    />
  );
}

// Botão que envia um formulário.
// Desabilita durante o envio: evita lançamentos repetidos por duplo clique.
export function BotaoEnviar({
  children,
  disabled,
  enviando,
  ...props
}: Props & { enviando?: boolean }) {
  return (
    <Botao type="submit" disabled={enviando || disabled} {...props}>
      {children}
    </Botao>
  );
}
