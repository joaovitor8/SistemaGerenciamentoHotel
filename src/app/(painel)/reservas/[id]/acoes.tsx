// O que é: os botões e formulários de ação da reserva: confirmar, datas, quarto, check-in,
// check-out, cancelamento e ajuste de diária.
// Onde é usado: reservas/[id]/page.tsx.

"use client";

import { useState } from "react";
import { formatarBRL } from "@/lib/dinheiro";
import { formatarData } from "@/lib/datas";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import {
  ajustarValorAcao,
  alterarDatasAcao,
  cancelarReservaAcao,
  checkinAcao,
  checkoutAcao,
  confirmarReservaAcao,
  naoCompareceuAcao,
  trocarQuartoAcao,
} from "../actions";
import { CamposAcompanhantes } from "../acompanhantes";

type DadosReserva = {
  id: string;
  situacao: string;
  entrada: string;
  saida: string;
  quartoId: string;
};

// Confirma uma reserva pendente.
export function ConfirmarReserva({ reservaId }: { reservaId: string }) {
  const { resultado, enviando, form } = useFormulario(confirmarReservaAcao);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="reservaId" value={reservaId} />
      <AvisoResultado resultado={resultado} />
      <BotaoEnviar enviando={enviando}>Confirmar reserva</BotaoEnviar>
    </form>
  );
}

// Check-in com a lista de acompanhantes.
export function FormularioCheckin({ reservaId }: { reservaId: string }) {
  const { resultado, enviando, form } = useFormulario(checkinAcao);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reservaId} />
      <AvisoResultado resultado={resultado} />
      <CamposAcompanhantes />
      <BotaoEnviar enviando={enviando}>Fazer check-in</BotaoEnviar>
    </form>
  );
}

// Check-out, com a opção de manter as noites não usadas para quem pode.
export function FormularioCheckout({
  reservaId,
  hospedagemId,
  saidaAntecipada,
  podeManterNoites,
}: {
  reservaId: string;
  hospedagemId: string;
  saidaAntecipada: boolean;
  podeManterNoites: boolean;
}) {
  const { resultado, enviando, form } = useFormulario(checkoutAcao);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reservaId} />
      <input type="hidden" name="hospedagemId" value={hospedagemId} />
      <AvisoResultado resultado={resultado} />
      {saidaAntecipada && podeManterNoites && (
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="manterNoites" className="size-4 accent-pinho" />
          Manter na conta as noites não usadas
        </label>
      )}
      <Confirmar
        rotulo="Fazer check-out"
        variante="primario"
        titulo="Fazer o check-out?"
        descricao={
          saidaAntecipada
            ? "A saída é antes da data prevista. Sem marcar a opção acima, as noites não usadas saem da conta."
            : "O quarto vai para limpeza e a reserva é concluída."
        }
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}

// Altera as datas. Com o hóspede no quarto, a entrada fica fixa.
export function FormularioDatas({ reserva, entradaFixa }: { reserva: DadosReserva; entradaFixa: boolean }) {
  const { resultado: r, enviando, form } = useFormulario(alterarDatasAcao);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reserva.id} />
      <AvisoResultado resultado={r} sucesso="Datas alteradas." />
      <div className="grid gap-3 sm:grid-cols-2">
        {entradaFixa ? (
          <input type="hidden" name="entrada" value={reserva.entrada} />
        ) : (
          <CampoForm rotulo="Nova entrada" name="entrada" type="date" defaultValue={reserva.entrada} erro={erroDoCampo(r, "entrada")} required />
        )}
        <CampoForm rotulo="Nova saída" name="saida" type="date" defaultValue={reserva.saida} erro={erroDoCampo(r, "saida")} required />
      </div>
      <BotaoEnviar variante="secundario" enviando={enviando}>
        Salvar datas
      </BotaoEnviar>
    </form>
  );
}

// Troca o quarto da reserva.
export function FormularioTrocaQuarto({
  reserva,
  quartos,
}: {
  reserva: DadosReserva;
  quartos: { id: string; numero: string; categoria: string }[];
}) {
  const { resultado, enviando, form } = useFormulario(trocarQuartoAcao);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reserva.id} />
      <AvisoResultado resultado={resultado} sucesso="Quarto trocado." />
      <CampoSelecao rotulo="Novo quarto" name="quartoId" defaultValue={reserva.quartoId}>
        {quartos.map((q) => (
          <option key={q.id} value={q.id}>
            {q.numero} ({q.categoria})
          </option>
        ))}
      </CampoSelecao>
      <BotaoEnviar variante="secundario" enviando={enviando}>
        Trocar quarto
      </BotaoEnviar>
    </form>
  );
}

// Cancela com motivo, depois de confirmar.
export function FormularioCancelamento({ reservaId }: { reservaId: string }) {
  const { resultado: r, enviando, form } = useFormulario(cancelarReservaAcao);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reservaId} />
      <AvisoResultado resultado={r} />
      <CampoForm rotulo="Motivo do cancelamento" name="motivo" erro={erroDoCampo(r, "motivo")} required />
      <Confirmar
        rotulo="Cancelar reserva"
        titulo="Cancelar a reserva?"
        descricao="O quarto fica livre para outras reservas. Pagamentos e multas são tratados na conta."
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}

// Registra que o hóspede não veio.
export function FormularioNaoCompareceu({ reservaId }: { reservaId: string }) {
  const { resultado, enviando, form } = useFormulario(naoCompareceuAcao);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="reservaId" value={reservaId} />
      <AvisoResultado resultado={resultado} />
      <Confirmar
        rotulo="Não compareceu"
        titulo="Marcar que o hóspede não compareceu?"
        descricao="O quarto fica livre a partir de agora."
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}

// Uma noite da reserva, com o ajuste de valor para quem pode.
export function LinhaNoite({
  reservaId,
  noite,
  podeAjustar,
}: {
  reservaId: string;
  noite: { data: string; valor: number };
  podeAjustar: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const { resultado: r, enviando, form } = useFormulario(ajustarValorAcao);
  return (
    <>
      <tr>
        <td>{formatarData(noite.data)}</td>
        <td>{formatarBRL(noite.valor)}</td>
        {podeAjustar && (
          <td>
            <Botao variante="secundario" onClick={() => setAberto(!aberto)}>
              {aberto ? "Fechar" : "Ajustar"}
            </Botao>
          </td>
        )}
      </tr>
      {aberto && (
        <tr>
          <td colSpan={3}>
            <form {...form} className="grid items-end gap-3 sm:grid-cols-[10rem_1fr_auto]">
              <input type="hidden" name="reservaId" value={reservaId} />
              <input type="hidden" name="data" value={noite.data} />
              <div className="sm:col-span-3">
                <AvisoResultado resultado={r} sucesso="Valor ajustado." />
              </div>
              <CampoForm rotulo="Novo valor" name="valor" inputMode="decimal" defaultValue={formatarBRL(noite.valor)} erro={erroDoCampo(r, "valor")} required />
              <CampoForm rotulo="Motivo" name="motivo" erro={erroDoCampo(r, "motivo")} required />
              <BotaoEnviar enviando={enviando}>Salvar</BotaoEnviar>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
