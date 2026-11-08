// O que é: o formulário de nova reserva.
// Onde é usado: reservas/nova/page.tsx.

"use client";

import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao, CampoTexto } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { criarReservaAcao } from "../actions";
import { SeletorHospede } from "../seletor-hospede";

type OpcaoQuarto = { id: string; numero: string; categoria: string; capacidade: number };

// Campos da reserva: titular, quarto, datas, pessoas e situação.
export function FormularioReserva({
  quartos,
  quartoInicial,
  entradaInicial,
  saidaInicial,
  podeCriarHospede,
}: {
  quartos: OpcaoQuarto[];
  quartoInicial?: string;
  entradaInicial: string;
  saidaInicial: string;
  podeCriarHospede: boolean;
}) {
  const { resultado: r, enviando, form } = useFormulario(criarReservaAcao);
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
      <div className="grid gap-4 sm:grid-cols-3">
        <CampoForm rotulo="Entrada" name="entrada" type="date" defaultValue={entradaInicial} erro={erro("entrada")} required />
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
      <CampoSelecao
        rotulo="Situação"
        name="situacao"
        defaultValue="confirmada"
        ajuda="Use pendente enquanto aguarda o sinal ou a confirmação do hóspede."
      >
        <option value="confirmada">Confirmada</option>
        <option value="pendente">Pendente</option>
      </CampoSelecao>
      <CampoTexto rotulo="Observações" name="observacoes" rows={3} erro={erro("observacoes")} />
      <BotaoEnviar enviando={enviando}>Criar reserva</BotaoEnviar>
    </form>
  );
}
