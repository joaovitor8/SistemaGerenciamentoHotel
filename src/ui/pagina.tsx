export function CabecalhoPagina({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-prose text-sm text-tinta-suave">{descricao}</p>}
      </div>
      {children}
    </header>
  );
}

export function AcessoNegado() {
  return (
    <div className="max-w-prose">
      <h1 className="text-2xl font-semibold tracking-tight">Acesso negado</h1>
      <p className="mt-2 text-tinta-suave">
        Seu perfil não inclui esta área. Peça ao administrador para ajustar suas permissões.
      </p>
    </div>
  );
}

export function Tabela({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded border border-linha bg-superficie">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm [&_td]:border-t [&_td]:border-linha [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:text-tinta-suave">
        {children}
      </table>
    </div>
  );
}
