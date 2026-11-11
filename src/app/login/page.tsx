// O que é: a página de login.
// Onde é usado: rota /login.

import { redirect } from "next/navigation";
import { caminhoInterno } from "@/lib/campos";
import { obterAtorOpcional } from "@/modules/acesso/sessao-next";
import { FormularioLogin } from "./formulario";

export const metadata = { title: "Entrar" };

// Mostra o login, ou vai à página pedida se já estiver logado.
export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const voltar = caminhoInterno((await searchParams).voltar);
  if (await obterAtorOpcional()) redirect(voltar);
  return (
    <div className="flex min-h-dvh items-center justify-center bg-pinho px-4 py-8">
      <main className="w-full max-w-sm rounded bg-papel p-6">
        <h1 className="mb-5 text-2xl font-semibold tracking-tight">Entrar no sistema do hotel</h1>
        <FormularioLogin voltar={voltar} />
        <p className="mt-4 text-sm text-tinta-suave">
          Esqueceu a senha? Peça ao administrador uma senha temporária.
        </p>
      </main>
    </div>
  );
}
