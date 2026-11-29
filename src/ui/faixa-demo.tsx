// O que é: a faixa que avisa que o sistema é uma demonstração com dados fictícios.
// Onde é usado: layout do painel e tela de login. Só aparece com DEMO=1.

import { modoDemo } from "@/lib/demo";

// Faixa fina no topo; não aparece na impressão.
export function FaixaDemo() {
  if (!modoDemo()) return null;
  return (
    <div role="note" className="nao-imprimir border-b border-latao/40 bg-[#f6ecd6] px-4 py-1.5 text-center text-sm font-medium text-tinta">
      Ambiente de demonstração com dados fictícios · os dados voltam ao original toda madrugada
    </div>
  );
}
