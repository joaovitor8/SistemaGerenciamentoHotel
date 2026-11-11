// O que é: barra com a proporção de quartos em cada status, com legenda.
// Onde é usado: dashboard.

import type { StatusQuarto } from "@/modules/quartos/rules";
import { NOMES_STATUS } from "./status";

const ORDEM: StatusQuarto[] = ["ocupado", "reservado", "limpeza", "manutencao", "disponivel"];

const FUNDO: Record<StatusQuarto, string> = {
  ocupado: "bg-ocupado",
  reservado: "bg-reservado",
  limpeza: "bg-limpeza",
  manutencao: "bg-manutencao",
  disponivel: "bg-disponivel",
};

// A barra é só visual; a legenda com os números é o que leitores de tela leem.
export function BarraStatus({ contagem }: { contagem: Record<StatusQuarto, number> }) {
  const total = ORDEM.reduce((s, k) => s + contagem[k], 0);
  return (
    <div className="space-y-3">
      <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-linha">
        {total > 0 &&
          ORDEM.map((k) =>
            contagem[k] > 0 ? (
              <div key={k} className={FUNDO[k]} style={{ width: `${(contagem[k] / total) * 100}%` }} />
            ) : null,
          )}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {ORDEM.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span aria-hidden className={`inline-block size-2.5 rounded-full ${FUNDO[k]}`} />
            {NOMES_STATUS[k]}: <strong className="tabular-nums">{contagem[k]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
