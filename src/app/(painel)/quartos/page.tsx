// O que é: o painel de quartos, com o status de cada um hoje e os avisos do dia.
// Onde é usado: rota /quartos. A governança usa no celular. Com ?quarto=<id>, mostra só aquele (QR da porta).

import Link from "next/link";
import { formatarData, hojeBrasil } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { chegadasDe, painelQuartos, saidasAtrasadas } from "@/modules/hospedagens/service";
import { bloqueiosFuturos } from "@/modules/reservas/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { COR_STATUS, NOMES_STATUS } from "@/ui/status";
import { Bloquear, EncerrarManutencao, MarcarLimpo, MarcarSujo } from "./acoes";

export const metadata = { title: "Quartos" };

// Mostra um cartão por quarto e, para a recepção, chegadas e saídas atrasadas.
export default async function PaginaPainelQuartos({ searchParams }: { searchParams: Promise<{ quarto?: string }> }) {
  const so = (await searchParams).quarto;
  const ator = await obterAtor();
  if (!ator.permissoes.has("quartos.ver")) return <AcessoNegado />;
  const pode = (p: Parameters<typeof ator.permissoes.has>[0]) => ator.permissoes.has(p);
  const hoje = hojeBrasil();
  const [todos, atrasadas, chegadas, futuros] = await Promise.all([
    painelQuartos(ator, hoje),
    pode("hospedagens.ver") ? saidasAtrasadas(ator, hoje) : Promise.resolve([]),
    pode("reservas.ver") ? chegadasDe(ator, hoje) : Promise.resolve([]),
    bloqueiosFuturos(ator),
  ]);
  const quartos = so ? todos.filter((q) => q.quartoId === so) : todos;
  const podeChegadaSemReserva = pode("reservas.criar") && pode("hospedagens.checkin");

  return (
    <>
      <CabecalhoPagina titulo="Quartos" descricao={`Situação de hoje, ${formatarData(hoje)}.`} />

      {atrasadas.length > 0 && (
        <section role="alert" className="mb-4 rounded border border-perigo/40 bg-superficie p-4">
          <h2 className="font-semibold text-perigo">Saídas atrasadas</h2>
          <ul className="mt-1 text-sm">
            {atrasadas.map((a) => (
              <li key={a.hospedagemId}>
                <Link href={`/reservas/${a.reservaId}`} className="underline">
                  Quarto {a.quarto}: {a.hospede}, saída prevista para {formatarData(a.saida)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {chegadas.length > 0 && (
        <p className="mb-4 text-sm text-tinta-suave">
          {chegadas.length === 1 ? "1 chegada prevista hoje." : `${chegadas.length} chegadas previstas hoje.`}
        </p>
      )}

      {so && (
        <p className="mb-4">
          <Link href="/quartos" className="underline">
            Ver todos os quartos
          </Link>
        </p>
      )}
      {quartos.length === 0 ? (
        <p className="text-tinta-suave">Nenhum quarto ativo.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quartos.map((q) => (
            <article
              key={q.quartoId}
              aria-labelledby={`quarto-${q.quartoId}`}
              className="rounded border border-linha bg-superficie p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 id={`quarto-${q.quartoId}`} className="text-xl font-semibold">
                  Quarto {q.numero}
                </h2>
                <span className="text-sm text-tinta-suave">{q.categoria}</span>
              </div>
              <p className="mt-2">
                <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${COR_STATUS[q.status]}`}>
                  {NOMES_STATUS[q.status]}
                </span>
                {q.status === "limpeza" && q.chegadaHoje && (
                  <span className="ml-2 text-sm text-tinta-suave">com chegada hoje</span>
                )}
              </p>
              {q.hospede && (
                <p className="text-sm">
                  {q.reservaId ? (
                    <Link href={`/reservas/${q.reservaId}`} className="underline">
                      {q.hospede}
                    </Link>
                  ) : (
                    q.hospede
                  )}
                  {q.saidaPrevista && q.status === "ocupado" && `, saída ${formatarData(q.saidaPrevista)}`}
                </p>
              )}
              {q.motivoBloqueio && <p className="text-sm">Motivo: {q.motivoBloqueio}</p>}
              {futuros
                .filter((b) => b.quartoId === q.quartoId)
                .map((b) => (
                  <div key={b.id} className="mt-2 rounded bg-papel p-2 text-sm">
                    <p>
                      Manutenção de {formatarData(b.inicio)} a {formatarData(b.fim)}
                      {b.motivo && `: ${b.motivo}`}
                    </p>
                    {pode("quartos.bloquear") && (
                      <div className="mt-2">
                        <EncerrarManutencao bloqueioId={b.id} rotulo="Cancelar manutenção" />
                      </div>
                    )}
                  </div>
                ))}

              <div className="mt-3 grid gap-2">
                {q.situacao === "limpeza" && pode("quartos.alterar_limpeza") && <MarcarLimpo quartoId={q.quartoId} />}
                {q.situacao === "livre" && q.status !== "ocupado" && pode("quartos.alterar_limpeza") && (
                  <MarcarSujo quartoId={q.quartoId} />
                )}
                {q.status === "manutencao" && q.bloqueioId && pode("quartos.bloquear") && (
                  <EncerrarManutencao bloqueioId={q.bloqueioId} />
                )}
                {q.status === "disponivel" && podeChegadaSemReserva && (
                  <Link
                    href={`/hospedagens/nova?quarto=${q.quartoId}`}
                    className="inline-flex min-h-11 items-center justify-center rounded bg-pinho px-4 text-sm font-semibold text-white hover:bg-pinho-escuro"
                  >
                    Chegada sem reserva
                  </Link>
                )}
                {q.status !== "manutencao" && q.status !== "ocupado" && pode("quartos.bloquear") && (
                  <Bloquear quartoId={q.quartoId} hoje={hoje} />
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
