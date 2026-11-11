// O que é: a página inicial após o login: o dashboard do dia, ou os atalhos do perfil.
// Onde é usado: rota /.

import Link from "next/link";
import { formatarData } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { dadosDashboard } from "@/modules/relatorios/dashboard";
import { BarraStatus } from "@/ui/barra-status";
import { Kpi } from "@/ui/kpi";
import { itensDoMenu } from "@/ui/menu";
import { CabecalhoPagina } from "@/ui/pagina";

const porcento = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

type Pessoa = { reservaId: string; hospede: string; quarto: string; saida: string };

// Uma lista curta de reservas com link, com título e texto para quando está vazia.
function Lista({ id, titulo, pessoas, vazio, alerta, data }: {
  id: string;
  titulo: string;
  pessoas: Pessoa[];
  vazio: string;
  alerta?: boolean;
  data?: boolean;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`rounded border bg-superficie p-4 ${alerta ? "border-perigo/40" : "border-linha"}`}
    >
      <h2 id={id} className={`font-semibold ${alerta ? "text-perigo" : ""}`}>
        {titulo}
      </h2>
      {pessoas.length === 0 ? (
        <p className="mt-1 text-sm text-tinta-suave">{vazio}</p>
      ) : (
        <ul className="mt-2 divide-y divide-linha text-sm">
          {pessoas.map((p) => (
            <li key={p.reservaId}>
              <Link href={`/reservas/${p.reservaId}`} className="flex min-h-10 items-center gap-2 hover:underline">
                <span className="w-14 shrink-0 font-semibold">Q. {p.quarto}</span>
                <span className="min-w-0 truncate">{p.hospede}</span>
                {data && <span className="ml-auto shrink-0 text-tinta-suave">{formatarData(p.saida)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Atalhos do perfil, para quem não vê o dashboard.
function Atalhos({ itens }: { itens: ReturnType<typeof itensDoMenu> }) {
  if (itens.length === 0)
    return (
      <p className="text-tinta-suave">
        Seu perfil ainda não tem áreas liberadas. Peça ao administrador para ajustar suas permissões.
      </p>
    );
  return (
    <ul className="max-w-sm divide-y divide-linha border-y border-linha">
      {itens.map((item) => (
        <li key={item.rota}>
          <Link href={item.rota} className="flex min-h-11 items-center hover:underline">
            {item.titulo}
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Mostra o resumo do dia para quem pode ver o dashboard.
export default async function PaginaInicial() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("dashboard.ver"))
    return (
      <>
        <CabecalhoPagina titulo={`Olá, ${ator.nome}`} />
        <Atalhos itens={itensDoMenu(ator.permissoes)} />
      </>
    );
  const d = await dadosDashboard(ator);
  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${ator.nome}`} descricao={`Resumo de hoje, ${formatarData(d.hoje)}.`} />
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi rotulo="Ocupação hoje" valor={porcento.format(d.ocupacaoHoje)} />
          <Kpi rotulo="Chegadas" valor={String(d.chegadas.length)} />
          <Kpi rotulo="Saídas" valor={String(d.saidas.length + d.saidasAtrasadas.length)} />
          <Kpi rotulo="Limpezas pendentes" valor={String(d.limpezasPendentes)} />
        </div>
        {d.receitaDia !== undefined && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi rotulo="Receita de hoje" valor={formatarBRL(d.receitaDia)} />
            <Kpi rotulo="Receita do mês" valor={formatarBRL(d.receitaMes ?? 0)} />
            <Kpi rotulo="Saldos em aberto" valor={formatarBRL(d.saldosEmAberto ?? 0)} detalhe="Hóspedes no hotel e que já saíram" />
            <Kpi rotulo="Parcelas a receber" valor={formatarBRL(d.parcelasPrevistas ?? 0)} detalhe="Próximos 30 dias, líquido" />
          </div>
        )}
        <section aria-labelledby="titulo-status" className="rounded border border-linha bg-superficie p-4">
          <h2 id="titulo-status" className="mb-3 font-semibold">
            Quartos agora
          </h2>
          <BarraStatus contagem={d.quartosPorStatus} />
        </section>
        {d.saidasAtrasadas.length > 0 && (
          <Lista id="titulo-atrasadas" titulo="Saídas atrasadas" pessoas={d.saidasAtrasadas} vazio="" alerta data />
        )}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Lista id="titulo-chegadas" titulo="Chegadas de hoje" pessoas={d.chegadas} vazio="Nenhuma chegada prevista." />
          <Lista id="titulo-saidas" titulo="Saídas de hoje" pessoas={d.saidas} vazio="Nenhuma saída prevista." />
        </div>
      </div>
    </>
  );
}
