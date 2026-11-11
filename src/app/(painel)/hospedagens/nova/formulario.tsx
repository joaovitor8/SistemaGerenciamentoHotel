// O que é: o formulário de chegada sem reserva (check-in direto).
// Onde é usado: hospedagens/nova/page.tsx.

"use client";

import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { CamposAcompanhantes } from "../../reservas/acompanhantes";
import { chegadaSemReservaAcao } from "../../reservas/actions";
import { SeletorHospede } from "../../reservas/seletor-hospede";

type OpcaoQuarto = { id: string; numero: string; categoria: string; capacidade: number };

// Campos da chegada: titular, quarto, saída, pessoas e acompanhantes.
export function FormularioChegada({
  quartos,
  quartoInicial,
  saidaInicial,
  podeCriarHospede,
}: {
  quartos: OpcaoQuarto[];
  quartoInicial?: string;
  saidaInicial: string;
  podeCriarHospede: boolean;
}) {
  const { resultado: r, enviando, form } = useFormulario(chegadaSemReservaAcao);
  const erro = (campo: string) => erroDoCampo(r, campo);
  return (
    <form {...form} className="max-w-2xl space-y-4">
      <AvisoResultado resultado={r} />
      <SeletorHospede podeCriar={podeCriarHospede} erro={erro("titularId")} />
      <CampoSelecao rotulo="Quarto" name="quartoId" defaultValue={quartoInicial ?? ""} erro={erro("quartoId")} required>
        <option value="" disabled>
          Selecione
        </option>
        {quartos.map((q) => (
          <option key={q.id} value={q.id}>
            {q.numero} ({q.categoria}, até {q.capacidade} pessoas)
          </option>
        ))}
      </CampoSelecao>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm rotulo="Saída" name="saida" type="date" defaultValue={saidaInicial} erro={erro("saida")} required />
        <CampoForm
          rotulo="Número de hóspedes"
          name="numeroHospedes"
          type="number"
          min={1}
          defaultValue={1}
          erro={erro("numeroHospedes")}
          required
        />
      </div>
      <CamposAcompanhantes />
      <BotaoEnviar enviando={enviando}>Fazer check-in</BotaoEnviar>
    </form>
  );
}
