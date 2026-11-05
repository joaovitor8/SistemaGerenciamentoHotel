import { redirect } from "next/navigation";
import { obterAtorOpcional } from "@/modules/acesso/sessao-next";
import { FormularioTrocaSenha } from "./formulario";

export const metadata = { title: "Trocar senha" };

export default async function PaginaTrocaSenha() {
  const ator = await obterAtorOpcional();
  if (!ator) redirect("/login");
  return (
    <div className="flex min-h-dvh items-center justify-center bg-pinho px-4 py-8">
      <main className="w-full max-w-sm rounded bg-papel p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Trocar senha</h1>
        <p className="mb-5 mt-1 text-sm text-tinta-suave">
          {ator.trocarSenha
            ? "Sua senha é temporária. Crie uma nova para continuar."
            : "Depois da troca, seus outros acessos são encerrados."}
        </p>
        <FormularioTrocaSenha />
      </main>
    </div>
  );
}
