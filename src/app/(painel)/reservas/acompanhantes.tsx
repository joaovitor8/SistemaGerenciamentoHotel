// O que é: a lista de acompanhantes do check-in, com linhas que entram e saem.
// Onde é usado: ações da reserva (check-in) e formulário de chegada sem reserva.

"use client";

import { useState } from "react";
import { Botao } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";

// Campos de nome e documento para cada acompanhante.
export function CamposAcompanhantes() {
  const [linhas, setLinhas] = useState<number[]>([]);
  const [proxima, setProxima] = useState(0);
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">Acompanhantes</legend>
      {linhas.length === 0 && <p className="text-sm text-tinta-suave">Nenhum acompanhante.</p>}
      {linhas.map((i, posicao) => (
        <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <CampoForm rotulo={`Nome do acompanhante ${posicao + 1}`} name={`acompanhante_nome_${i}`} required />
          <CampoForm rotulo="Documento (opcional)" name={`acompanhante_documento_${i}`} />
          <Botao variante="secundario" onClick={() => setLinhas(linhas.filter((l) => l !== i))}>
            Remover
          </Botao>
        </div>
      ))}
      <Botao
        variante="secundario"
        onClick={() => {
          setLinhas([...linhas, proxima]);
          setProxima(proxima + 1);
        }}
      >
        Adicionar acompanhante
      </Botao>
    </fieldset>
  );
}
