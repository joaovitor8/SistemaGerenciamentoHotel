// O que é: um número de destaque com rótulo (indicador).
// Onde é usado: dashboard e resumo dos relatórios.

// Mostra o rótulo em cima e o valor grande embaixo.
export function Kpi({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="min-w-0 rounded border border-linha bg-superficie p-4">
      <p className="text-sm text-tinta-suave">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-tinta-suave">{detalhe}</p>}
    </div>
  );
}
