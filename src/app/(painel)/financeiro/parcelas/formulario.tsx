// O que é: a tabela de parcelas com seleção para dar baixa em lote.
// Onde é usado: financeiro/parcelas/page.tsx.

"use client";

import Link from "next/link";
import { formatarData } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { AvisoResultado } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { Tabela } from "@/ui/pagina";
import { baixarParcelasAcao } from "./actions";

type Parcela = {
  id: string;
  numero: number;
  quantidade: number | null;
  bruto: number;
  liquido: number;
  prevista: string;
  situacao: string;
  reservaId: string;
  hospede: string;
};

const SITUACAO: Record<string, string> = { pendente: "A receber", recebida: "Recebida", cancelada: "Cancelada" };

// Lista as parcelas; as pendentes podem ser marcadas para baixa.
export function TabelaParcelas({ parcelas, hoje, podeBaixar }: { parcelas: Parcela[]; hoje: string; podeBaixar: boolean }) {
  const { resultado, enviando, form } = useFormulario(baixarParcelasAcao);
  const pendentes = parcelas.some((p) => p.situacao === "pendente");
  return (
    <form {...form} className="space-y-3">
      <AvisoResultado resultado={resultado} sucesso={(n: number) => `${n} parcela(s) baixada(s).`} />
      <Tabela>
        <thead>
          <tr>
            {podeBaixar && <th>Receber</th>}
            <th>Hóspede</th>
            <th>Parcela</th>
            <th>Prevista</th>
            <th>Bruto</th>
            <th>Líquido</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {parcelas.map((p) => (
            <tr key={p.id}>
              {podeBaixar && (
                <td>
                  {p.situacao === "pendente" && (
                    <input
                      type="checkbox"
                      name="ids"
                      value={p.id}
                      aria-label={`Parcela ${p.numero} de ${p.hospede}`}
                      className="size-5 accent-pinho"
                    />
                  )}
                </td>
              )}
              <td>
                <Link href={`/reservas/${p.reservaId}`} className="underline-offset-2 hover:underline">
                  {p.hospede}
                </Link>
              </td>
              <td>
                {p.numero}/{p.quantidade ?? 1}
              </td>
              <td>{formatarData(p.prevista)}</td>
              <td>{formatarBRL(p.bruto)}</td>
              <td>{formatarBRL(p.liquido)}</td>
              <td>{SITUACAO[p.situacao]}</td>
            </tr>
          ))}
          {parcelas.length === 0 && (
            <tr>
              <td colSpan={7} className="text-tinta-suave">
                Nenhuma parcela nesta lista.
              </td>
            </tr>
          )}
        </tbody>
      </Tabela>
      {podeBaixar && pendentes && (
        <div className="flex flex-wrap items-end gap-3">
          <CampoForm rotulo="Recebidas em" name="recebidaEm" type="date" defaultValue={hoje} required />
          <BotaoEnviar enviando={enviando}>Dar baixa nas selecionadas</BotaoEnviar>
        </div>
      )}
    </form>
  );
}
