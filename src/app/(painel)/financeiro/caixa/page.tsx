// O que é: a página do caixa: turno atual, movimentos e histórico de fechamentos.
// Onde é usado: rota /financeiro/caixa.

import { db } from "@/lib/db";
import { formatarDataHora } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { listarTurnos, obterTurno, turnoAberto } from "@/modules/caixa/service";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { AbrirCaixa, FecharCaixa, Movimento } from "./formularios";

export const metadata = { title: "Caixa" };

const TIPOS: Record<string, string> = {
  pagamento: "Pagamento",
  estorno: "Estorno",
  despesa: "Despesa",
  sangria: "Sangria",
  reforco: "Reforço",
};

// Mostra o turno aberto ou o formulário para abrir, e os últimos fechamentos.
export default async function PaginaCaixa() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("caixa.ver")) return <AcessoNegado />;
  const podeOperar = ator.permissoes.has("caixa.operar");
  const aberto = await turnoAberto(db);
  const turno = aberto ? await obterTurno(ator, aberto.id) : null;
  const { itens: historico } = await listarTurnos(ator, { pagina: 1 });
  const ultimoFechado = historico.find((t) => t.fechadoEm);

  return (
    <>
      <CabecalhoPagina titulo="Caixa" descricao="Dinheiro físico da recepção. PIX e cartão aparecem só para conferência." />
      {!turno ? (
        <section className="mb-8 space-y-4">
          <p className="text-tinta-suave">O caixa está fechado.</p>
          {ultimoFechado && (
            <p role="status" className="text-sm">
              Último fechamento em {formatarDataHora(ultimoFechado.fechadoEm!)}: esperado{" "}
              {formatarBRL(ultimoFechado.valorEsperado!)}, contado {formatarBRL(ultimoFechado.valorContado!)}.{" "}
              <strong>Diferença de {formatarBRL(ultimoFechado.diferenca!)}</strong>.
            </p>
          )}
          {podeOperar && <AbrirCaixa />}
        </section>
      ) : (
        <section className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-3">
            <p>
              Aberto em {formatarDataHora(turno.abertoEm)} com {formatarBRL(turno.valorInicial)}.
            </p>
            <p className="text-lg font-semibold">Esperado na gaveta: {formatarBRL(turno.esperado)}</p>
            <Tabela>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Movimento</th>
                  <th>Valor</th>
                </tr>
              </thead>
              <tbody>
                {turno.movimentos.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap">{formatarDataHora(m.criadoEm)}</td>
                    <td>
                      {TIPOS[m.tipo]}
                      {m.motivo && `: ${m.motivo}`}
                    </td>
                    <td>{formatarBRL(m.valor)}</td>
                  </tr>
                ))}
                {turno.movimentos.length === 0 && (
                  <tr>
                    <td colSpan={3} className="text-tinta-suave">
                      Nenhum movimento em dinheiro neste turno.
                    </td>
                  </tr>
                )}
              </tbody>
            </Tabela>
          </div>
          {podeOperar && (
            <div className="space-y-6 rounded border border-linha bg-superficie p-4">
              <Movimento tipo="sangria" />
              <Movimento tipo="reforco" />
              <FecharCaixa turnoId={turno.id} />
            </div>
          )}
        </section>
      )}

      <h2 className="mb-3 text-lg font-semibold">Turnos anteriores</h2>
      <Tabela>
        <thead>
          <tr>
            <th>Abertura</th>
            <th>Fechamento</th>
            <th>Esperado</th>
            <th>Contado</th>
            <th>Diferença</th>
          </tr>
        </thead>
        <tbody>
          {historico
            .filter((t) => t.fechadoEm)
            .map((t) => (
              <tr key={t.id}>
                <td>{formatarDataHora(t.abertoEm)}</td>
                <td>{formatarDataHora(t.fechadoEm!)}</td>
                <td>{formatarBRL(t.valorEsperado!)}</td>
                <td>{formatarBRL(t.valorContado!)}</td>
                <td className={t.diferenca ? "font-semibold text-perigo" : undefined}>{formatarBRL(t.diferenca!)}</td>
              </tr>
            ))}
        </tbody>
      </Tabela>
    </>
  );
}
