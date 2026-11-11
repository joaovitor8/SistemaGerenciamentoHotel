// O que é: a tela de erro das páginas internas.
// Onde é usado: o Next.js mostra quando uma página falha.

"use client";

import { Botao } from "@/ui/botao";

// Mostra o código do erro e o botão para tentar de novo.
export default function ErroPainel({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-prose">
      <h1 className="text-2xl font-semibold tracking-tight">Esta página não abriu</h1>
      <p className="mt-2 text-tinta-suave">
        Tente de novo. Se continuar, informe ao suporte o código {error.digest ?? "indisponível"}.
      </p>
      <Botao className="mt-4" onClick={reset}>
        Tentar de novo
      </Botao>
    </div>
  );
}
