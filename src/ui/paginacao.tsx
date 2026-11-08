// O que é: os links de página anterior e próxima de uma lista.
// Onde é usado: listas com páginas, como a de hóspedes.

import Link from "next/link";

// Mostra os links só quando existe a página anterior ou a próxima.
export function Paginacao({
  pagina,
  total,
  porPagina,
  endereco,
}: {
  pagina: number;
  total: number;
  porPagina: number;
  endereco: (pagina: number) => string;
}) {
  const temProxima = pagina * porPagina < total;
  if (pagina <= 1 && !temProxima) return null;
  return (
    <nav aria-label="Páginas" className="mt-4 flex gap-4 text-sm">
      {pagina > 1 && (
        <Link className="underline" href={endereco(pagina - 1)}>
          Página anterior
        </Link>
      )}
      {temProxima && (
        <Link className="underline" href={endereco(pagina + 1)}>
          Próxima página
        </Link>
      )}
    </nav>
  );
}
