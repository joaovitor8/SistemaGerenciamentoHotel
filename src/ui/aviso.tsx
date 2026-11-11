// O que é: mensagens de erro e de sucesso dos formulários.
// Onde é usado: formulários em src/app.

import Link from "next/link";
import type { ResultadoAcao } from "@/lib/acao";

// Mostra uma mensagem de erro.
export function AvisoErro({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded border border-perigo/40 bg-superficie px-3 py-2 text-sm text-perigo">
      {children}
    </div>
  );
}

// Mostra uma mensagem de sucesso.
export function AvisoSucesso({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="rounded border border-sucesso/40 bg-superficie px-3 py-2 text-sm text-sucesso">
      {children}
    </div>
  );
}

// Escolhe a mensagem certa conforme o resultado da ação.
export function AvisoResultado<T>({
  resultado,
  sucesso,
}: {
  resultado: ResultadoAcao<T> | null;
  sucesso?: React.ReactNode | ((dados: T) => React.ReactNode);
}) {
  if (!resultado) return null;
  if (resultado.ok) {
    if (!sucesso) return null;
    const conteudo =
      typeof sucesso === "function"
        ? (sucesso as (dados: T) => React.ReactNode)(resultado.dados)
        : sucesso;
    return <AvisoSucesso>{conteudo}</AvisoSucesso>;
  }
  return (
    <AvisoErro>
      {resultado.mensagem}
      {resultado.link && (
        <>
          {" "}
          <Link href={resultado.link} className="font-semibold underline">
            Ver detalhes
          </Link>
        </>
      )}
    </AvisoErro>
  );
}

// Devolve o erro de um campo específico, se houver.
export function erroDoCampo<T>(resultado: ResultadoAcao<T> | null, campo: string) {
  return resultado && !resultado.ok ? resultado.campos?.[campo] : undefined;
}
