// O que é: a estrutura das telas, com menu lateral e gaveta no celular.
// Onde é usado: src/app/(painel)/layout.tsx.

"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NOME_PRODUTO } from "./marca";
import type { ItemMenu } from "./menu";

// Mostra os links do menu e destaca a página atual.
function Navegacao({
  itens,
  aoNavegar,
}: {
  itens: ItemMenu[];
  aoNavegar?: () => void;
}) {
  const atual = usePathname();
  const grupos = [...new Set(itens.map((i) => i.grupo))];
  return (
    <nav aria-label="Principal" className="flex-1 overflow-y-auto py-4 pl-3">
      {grupos.map((grupo) => (
        <div key={grupo} className="mb-5">
          <p className="mb-1 px-3 text-xs font-medium text-pinho-claro/80">{grupo}</p>
          <ul>
            {itens
              .filter((i) => i.grupo === grupo)
              .map((item) => {
                const ativo = atual === item.rota || atual.startsWith(`${item.rota}/`);
                return (
                  <li key={item.rota}>
                    <Link
                      href={item.rota}
                      onClick={aoNavegar}
                      aria-current={ativo ? "page" : undefined}
                      className={
                        ativo
                          ? "relative flex min-h-11 items-center rounded-l-full bg-papel pl-8 pr-3 text-sm font-semibold text-tinta before:absolute before:left-3 before:size-2.5 before:rounded-full before:border-2 before:border-latao"
                          : "flex min-h-11 items-center rounded-l-full pl-8 pr-3 text-sm text-white/85 hover:bg-white/10 hover:text-white"
                      }
                    >
                      {item.titulo}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Mostra o nome do usuário e os atalhos de trocar senha e sair.
function Rodape({ nome, sair }: { nome: string; sair: () => Promise<void> }) {
  return (
    <div className="border-t border-white/15 p-4 text-sm text-white">
      <p className="truncate">{nome}</p>
      <div className="mt-1 flex gap-3">
        <Link href="/trocar-senha" className="text-pinho-claro underline-offset-2 hover:underline">
          Trocar senha
        </Link>
        <form action={sair}>
          <button type="submit" className="text-pinho-claro underline-offset-2 hover:underline">
            Sair
          </button>
        </form>
      </div>
    </div>
  );
}

// Mostra o nome do sistema, com link para o início.
function Marca() {
  return (
    <Link href="/" className="block px-6 py-5 text-lg font-semibold tracking-tight text-white">
      {NOME_PRODUTO}
    </Link>
  );
}

// Monta o menu e a área de conteúdo da página.
export function Casca({
  itens,
  nome,
  sair,
  children,
}: {
  itens: ItemMenu[];
  nome: string;
  sair: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="min-h-dvh md:flex">
      <aside className="nao-imprimir hidden w-60 shrink-0 flex-col bg-pinho md:sticky md:top-0 md:flex md:h-dvh">
        <Marca />
        <Navegacao itens={itens} />
        <Rodape nome={nome} sair={sair} />
      </aside>

      <div className="nao-imprimir flex items-center justify-between bg-pinho pr-2 md:hidden">
        <Marca />
        <Dialog.Root open={aberto} onOpenChange={setAberto}>
          <Dialog.Trigger className="min-h-11 rounded px-3 text-sm font-semibold text-white">
            Abrir menu
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/50" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-pinho">
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Description className="sr-only">Navegação do sistema</Dialog.Description>
              <div className="flex items-center justify-between pr-2">
                <Marca />
                <Dialog.Close className="min-h-11 rounded px-3 text-sm font-semibold text-white">
                  Fechar menu
                </Dialog.Close>
              </div>
              <Navegacao itens={itens} aoNavegar={() => setAberto(false)} />
              <Rodape nome={nome} sair={sair} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}
