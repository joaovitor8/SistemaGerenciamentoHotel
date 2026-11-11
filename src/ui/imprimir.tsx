// O que é: o botão que abre a impressão do navegador. Some na própria impressão.
// Onde é usado: folha de QR Codes dos quartos e telas de relatório.

"use client";

import { Botao } from "./botao";

// Chama a impressão da página atual.
export function BotaoImprimir() {
  return (
    <Botao variante="secundario" className="nao-imprimir" onClick={() => window.print()}>
      Imprimir
    </Botao>
  );
}
