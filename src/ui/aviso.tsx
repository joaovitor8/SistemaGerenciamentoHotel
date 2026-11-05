import Link from "next/link";
import type { ResultadoAcao } from "@/lib/acao";

export function AvisoErro({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded border border-perigo/40 bg-superficie px-3 py-2 text-sm text-perigo">
      {children}
    </div>
  );
}

export function AvisoSucesso({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="rounded border border-sucesso/40 bg-superficie px-3 py-2 text-sm text-sucesso">
      {children}
    </div>
  );
}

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

export function erroDoCampo<T>(resultado: ResultadoAcao<T> | null, campo: string) {
  return resultado && !resultado.ok ? resultado.campos?.[campo] : undefined;
}
