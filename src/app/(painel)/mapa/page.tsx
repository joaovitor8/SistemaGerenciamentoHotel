// O que é: o mapa de reservas: uma grade de quartos por dias.
// Onde é usado: rota /mapa, tela central da recepção.

import Link from "next/link";
import { adicionarDias, ehDataValida, formatarData, hojeBrasil, noitesEntre } from "@/lib/datas";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { mapaReservas, type BlocoMapa } from "@/modules/reservas/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { COR_SITUACAO, NOMES_SITUACAO } from "@/ui/status";

export const metadata = { title: "Mapa de reservas" };

const DIAS = 14;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const COLUNAS = `7rem repeat(${DIAS}, minmax(3.25rem, 1fr))`;

// Nome curto do dia da semana de uma data AAAA-MM-DD.
function diaDaSemana(data: string): string {
  return SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()];
}

// Um bloco de reserva ou bloqueio, ocupando as colunas das noites dentro da janela.
function Bloco({ bloco, dias }: { bloco: BlocoMapa; dias: string[] }) {
  const inicio = Math.max(0, dias.indexOf(bloco.entrada < dias[0] ? dias[0] : bloco.entrada));
  const ultimo = dias.findLastIndex((d) => d < bloco.saida);
  const estilo = { gridColumn: `${inicio + 2} / ${ultimo + 3}` };
  if (bloco.tipo === "bloqueio")
    return (
      <div
        style={estilo}
        className="z-10 m-0.5 truncate rounded bg-manutencao/15 px-2 py-1 text-xs font-medium text-manutencao"
        title={bloco.motivo ?? "Manutenção"}
      >
        Manutenção{bloco.motivo ? `: ${bloco.motivo}` : ""}
      </div>
    );
  const situacao = bloco.situacao!;
  return (
    <Link
      href={`/reservas/${bloco.reservaId}`}
      style={estilo}
      title={`${bloco.titular}, ${NOMES_SITUACAO[situacao]}, ${formatarData(bloco.entrada)} a ${formatarData(bloco.saida)}`}
      className={`z-10 m-0.5 flex min-h-9 items-center truncate rounded px-2 text-xs font-medium ${COR_SITUACAO[situacao]}`}
    >
      {bloco.titular}
    </Link>
  );
}

// Monta a grade de 14 dias a partir da data pedida.
export default async function PaginaMapa({ searchParams }: { searchParams: Promise<{ inicio?: string }> }) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("reservas.ver")) return <AcessoNegado />;
  const hoje = hojeBrasil();
  const pedido = (await searchParams).inicio;
  const inicio = typeof pedido === "string" && ehDataValida(pedido) ? pedido : hoje;
  const fim = adicionarDias(inicio, DIAS);
  const dias = noitesEntre(inicio, fim);
  const { quartos } = await mapaReservas(ator, inicio, fim);
  const podeReservar = ator.permissoes.has("reservas.criar");
  const navegacao = "inline-flex min-h-11 items-center rounded border border-linha bg-superficie px-3 text-sm sm:min-h-9";

  return (
    <>
      <CabecalhoPagina titulo="Mapa de reservas" descricao={`${formatarData(inicio)} a ${formatarData(adicionarDias(fim, -1))}`}>
        <nav aria-label="Período" className="flex flex-wrap gap-2">
          <Link className={navegacao} href={`/mapa?inicio=${adicionarDias(inicio, -7)}`}>
            Semana anterior
          </Link>
          <Link className={navegacao} href="/mapa">
            Hoje
          </Link>
          <Link className={navegacao} href={`/mapa?inicio=${adicionarDias(inicio, 7)}`}>
            Próxima semana
          </Link>
        </nav>
      </CabecalhoPagina>

      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-suave">
        <span><span className="mr-1 inline-block size-3 rounded border border-dashed border-reservado bg-reservado/15 align-middle" />Pendente</span>
        <span><span className="mr-1 inline-block size-3 rounded bg-reservado align-middle" />Confirmada</span>
        <span><span className="mr-1 inline-block size-3 rounded bg-ocupado align-middle" />Em hospedagem</span>
        <span><span className="mr-1 inline-block size-3 rounded bg-manutencao/15 align-middle" />Manutenção</span>
      </p>

      {quartos.length === 0 ? (
        <p className="text-tinta-suave">Nenhum quarto ativo. Cadastre os quartos em Cadastros, Quartos.</p>
      ) : (
        <div className="overflow-x-auto rounded border border-linha bg-superficie">
          <div className="min-w-max text-sm">
            <div className="grid border-b border-linha" style={{ gridTemplateColumns: COLUNAS }}>
              <div className="sticky left-0 z-20 bg-superficie px-2 py-2 font-medium text-tinta-suave">Quarto</div>
              {dias.map((d) => (
                <div key={d} className={`px-1 py-2 text-center text-xs ${d === hoje ? "font-semibold text-pinho" : "text-tinta-suave"}`}>
                  {diaDaSemana(d)}
                  <br />
                  {d.slice(8, 10)}/{d.slice(5, 7)}
                </div>
              ))}
            </div>
            {quartos.map((q) => {
              const ocupado = (dia: string) => q.blocos.some((b) => b.entrada <= dia && dia < b.saida);
              return (
                <div key={q.quartoId} className="grid border-b border-linha last:border-b-0" style={{ gridTemplateColumns: COLUNAS }}>
                  <div className="sticky left-0 z-20 bg-superficie px-2 py-2" style={{ gridRow: 1, gridColumn: 1 }}>
                    <span className="font-semibold">{q.numero}</span>
                    <span className="block truncate text-xs text-tinta-suave">{q.categoria}</span>
                  </div>
                  {dias.map((d, i) =>
                    ocupado(d) || !podeReservar || d < hoje ? (
                      <div key={d} style={{ gridRow: 1, gridColumn: i + 2 }} className="border-l border-linha/60" />
                    ) : (
                      <Link
                        key={d}
                        href={`/reservas/nova?quarto=${q.quartoId}&entrada=${d}`}
                        aria-label={`Reservar quarto ${q.numero} em ${formatarData(d)}`}
                        style={{ gridRow: 1, gridColumn: i + 2 }}
                        className="min-h-11 border-l border-linha/60 hover:bg-pinho-claro/40"
                      />
                    ),
                  )}
                  {q.blocos.map((b) => (
                    <div key={b.alocacaoId} className="contents [&>*]:row-start-1">
                      <Bloco bloco={b} dias={dias} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
