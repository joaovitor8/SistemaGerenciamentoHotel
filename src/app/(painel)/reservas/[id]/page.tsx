// O que é: a página de uma reserva, com dados, diárias e ações.
// Onde é usado: rota /reservas/[id], aberta pelo mapa, pela lista e pelos avisos de conflito.

import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { adicionarDias, formatarData, hojeBrasil } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { ErroNaoEncontrado } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { obterHospedagemDaReserva } from "@/modules/hospedagens/service";
import { listarQuartos } from "@/modules/quartos/service";
import { NOMES_SITUACAO } from "@/modules/reservas/rules";
import { obterReserva, type ReservaDetalhada } from "@/modules/reservas/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { SecaoConta } from "./conta";
import { SecaoLinkHospede } from "./link-hospede";
import {
  ConfirmarReserva,
  FormularioCancelamento,
  FormularioCheckin,
  FormularioCheckout,
  FormularioDatas,
  FormularioNaoCompareceu,
  FormularioTrocaQuarto,
  LinhaNoite,
} from "./acoes";

// Um bloco de ação com título.
function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded border border-linha bg-superficie p-4">
      <h2 className="mb-3 text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

// Mostra a reserva e só as ações que valem para a situação e o perfil.
export default async function PaginaReserva({ params }: { params: Promise<{ id: string }> }) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("reservas.ver")) return <AcessoNegado />;
  const { id } = await params;
  let reserva: ReservaDetalhada;
  try {
    reserva = await obterReserva(ator, id);
  } catch (erro) {
    if (erro instanceof ErroNaoEncontrado) notFound();
    throw erro;
  }
  const pode = (p: Parameters<typeof ator.permissoes.has>[0]) => ator.permissoes.has(p);
  const hoje = hojeBrasil();
  const hospedagem = await obterHospedagemDaReserva(db, reserva.id);
  // Mesma regra do check-out: a estadia fica com ao menos uma noite.
  const saidaEncurtada = hoje > adicionarDias(reserva.entrada, 1) ? hoje : adicionarDias(reserva.entrada, 1);
  const aguardando = reserva.situacao === "pendente" || reserva.situacao === "confirmada";
  const hospedado = reserva.situacao === "em_hospedagem";
  const alteravel = aguardando || hospedado;
  const quartos =
    alteravel && pode("reservas.editar") && pode("quartos.ver")
      ? (await listarQuartos(ator)).filter((q) => q.ativo && q.categoriaAtiva)
      : [];

  return (
    <>
      <CabecalhoPagina titulo={`Reserva de ${reserva.titular.nome}`}>
        <Link href="/mapa" className="text-sm underline">
          Voltar ao mapa
        </Link>
      </CabecalhoPagina>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-6">
          <dl className="grid gap-x-6 gap-y-2 rounded border border-linha bg-superficie p-4 sm:grid-cols-[auto_1fr]">
            <dt className="text-sm text-tinta-suave">Situação</dt>
            <dd className="font-semibold">{NOMES_SITUACAO[reserva.situacao]}</dd>
            <dt className="text-sm text-tinta-suave">Titular</dt>
            <dd>
              <Link href={`/hospedes/${reserva.titular.id}`} className="underline">
                {reserva.titular.nome}
              </Link>
            </dd>
            <dt className="text-sm text-tinta-suave">Quarto</dt>
            <dd>
              {reserva.quarto.numero} ({reserva.quarto.categoria})
            </dd>
            <dt className="text-sm text-tinta-suave">Período</dt>
            <dd>
              {formatarData(reserva.entrada)} a {formatarData(reserva.saida)}
            </dd>
            <dt className="text-sm text-tinta-suave">Hóspedes</dt>
            <dd>{reserva.numeroHospedes}</dd>
            {reserva.observacoes && (
              <>
                <dt className="text-sm text-tinta-suave">Observações</dt>
                <dd className="whitespace-pre-line">{reserva.observacoes}</dd>
              </>
            )}
            {reserva.motivoEncerramento && (
              <>
                <dt className="text-sm text-tinta-suave">Motivo</dt>
                <dd>{reserva.motivoEncerramento}</dd>
              </>
            )}
            {hospedagem && hospedagem.acompanhantes.length > 0 && (
              <>
                <dt className="text-sm text-tinta-suave">Acompanhantes</dt>
                <dd>{hospedagem.acompanhantes.map((a) => a.nome).join(", ")}</dd>
              </>
            )}
          </dl>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Diárias</h2>
            <Tabela>
              <thead>
                <tr>
                  <th>Noite</th>
                  <th>Valor</th>
                  {alteravel && pode("reservas.ajustar_valor") && <th>Ações</th>}
                </tr>
              </thead>
              <tbody>
                {reserva.noites.map((n) => (
                  <LinhaNoite
                    key={n.data}
                    reservaId={reserva.id}
                    noite={n}
                    podeAjustar={alteravel && pode("reservas.ajustar_valor")}
                  />
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="border-t border-linha px-3 py-2 font-semibold">Total das diárias</td>
                  <td className="border-t border-linha px-3 py-2 font-semibold">{formatarBRL(reserva.total)}</td>
                </tr>
              </tfoot>
            </Tabela>
          </section>
          {pode("contas.ver") && <SecaoConta ator={ator} reservaId={reserva.id} />}
          <SecaoLinkHospede reservaId={reserva.id} podeRevogar={pode("links.revogar")} />
        </div>

        <div className="space-y-4">
          {aguardando && pode("hospedagens.checkin") && (
            <Secao titulo="Check-in">
              <FormularioCheckin reservaId={reserva.id} />
            </Secao>
          )}
          {hospedado && hospedagem && pode("hospedagens.checkout") && (
            <Secao titulo="Check-out">
              <FormularioCheckout
                reservaId={reserva.id}
                hospedagemId={hospedagem.id}
                saidaAntecipada={saidaEncurtada < reserva.saida}
                podeManterNoites={pode("reservas.ajustar_valor")}
              />
            </Secao>
          )}
          {reserva.situacao === "pendente" && pode("reservas.editar") && (
            <Secao titulo="Confirmação">
              <ConfirmarReserva reservaId={reserva.id} />
            </Secao>
          )}
          {alteravel && pode("reservas.editar") && (
            <Secao titulo={hospedado ? "Prorrogar ou encurtar" : "Alterar datas"}>
              <FormularioDatas reserva={reserva} entradaFixa={hospedado} />
            </Secao>
          )}
          {alteravel && quartos.length > 0 && (
            <Secao titulo="Trocar quarto">
              <FormularioTrocaQuarto reserva={reserva} quartos={quartos} />
            </Secao>
          )}
          {aguardando && pode("reservas.cancelar") && (
            <Secao titulo="Cancelamento">
              <div className="space-y-4">
                <FormularioCancelamento reservaId={reserva.id} />
                {hoje >= reserva.entrada && <FormularioNaoCompareceu reservaId={reserva.id} />}
              </div>
            </Secao>
          )}
        </div>
      </div>
    </>
  );
}
