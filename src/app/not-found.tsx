// O que é: tela de página não encontrada.
// Onde é usado: o Next.js mostra quando o endereço não existe.

import Link from "next/link";

// Avisa do erro e oferece um link para o início.
export default function NaoEncontrado() {
  return (
    <main className="px-4 py-10 md:px-8">
      <h1 className="text-2xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="mt-2 text-tinta-suave">Confira o endereço ou volte para o início.</p>
      <Link href="/" className="mt-4 inline-block font-semibold underline">
        Ir para o início
      </Link>
    </main>
  );
}
