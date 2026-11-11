// O que é: a seção "Conta" da reserva: resumo, lançamentos, pagamentos e comprovantes.
// Onde é usado: reservas/[id]/page.tsx, para quem tem a permissão de ver contas.

import { randomUUID } from "node:crypto";
import { formatarDataHora } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import type { Ator } from "@/modules/acesso/service";
import { listarComprovantes } from "@/modules/cobranca/comprovantes";
import { descreverPagamento } from "@/modules/cobranca/conteudo-comprovante";
import { obterConta } from "@/modules/cobranca/service";
import { Tabela } from "@/ui/pagina";
import { EmitirComprovante, Estornar, FormularioLancamento, FormularioPagamento } from "./conta-formularios";

// Mostra a conta e só os formulários que o perfil pode usar.
export async function SecaoConta({ ator, reservaId }: { ator: Ator; reservaId: string }) {
  const pode = (p: Parameters<typeof ator.permissoes.has>[0]) => ator.permissoes.has(p);
  const conta = await obterConta(ator, reservaId);
  const comprovantes = pode("comprovantes.emitir") ? await listarComprovantes(ator, reservaId) : [];
  // Quanto de cada pagamento ainda pode ser estornado.
  const restante = (id: string, valor: number) =>
    valor + conta.pagamentos.filter((p) => p.estornoDeId === id).reduce((s, p) => s + p.valor, 0);
  const resumo: [string, number][] = [
    ["Diárias", conta.noites],
    ["Extras", conta.extras],
    ["Descontos", -conta.descontos],
    ["Total", conta.total],
    ["Pago", conta.pago],
    ["Saldo", conta.saldo],
  ];

  return (
    <section aria-labelledby="titulo-conta" className="space-y-4">
      <h2 id="titulo-conta" className="text-lg font-semibold">
        Conta
      </h2>
      <Tabela>
        <tbody>
          {resumo.map(([rotulo, valor]) => (
            <tr key={rotulo} className={rotulo === "Saldo" ? "font-semibold" : undefined}>
              <td>{rotulo}</td>
              <td>{formatarBRL(valor)}</td>
            </tr>
          ))}
        </tbody>
      </Tabela>
      {conta.saldo < 0 && (
        <p className="text-sm text-perigo">O hóspede tem {formatarBRL(-conta.saldo)} a receber de volta. Use o estorno.</p>
      )}

      {conta.lancamentos.length > 0 && (
        <Tabela>
          <thead>
            <tr>
              <th>Lançamento</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {conta.lancamentos.map((l) => (
              <tr key={l.id}>
                <td>{l.tipo === "desconto" ? `Desconto: ${l.descricao}` : l.descricao}</td>
                <td>{formatarBRL(l.tipo === "desconto" ? -l.valor : l.valor)}</td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}

      {conta.pagamentos.length > 0 && (
        <Tabela>
          <thead>
            <tr>
              <th>Pagamento</th>
              <th>Valor</th>
              <th>Quando</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {conta.pagamentos.map((p) => {
              const disponivel = p.valor > 0 ? restante(p.id, p.valor) : 0;
              return (
                <tr key={p.id}>
                  <td>{descreverPagamento(p)}</td>
                  <td>{formatarBRL(p.valor)}</td>
                  <td className="whitespace-nowrap">{formatarDataHora(p.criadoEm)}</td>
                  <td className="space-y-2">
                    {pode("pagamentos.estornar") && disponivel > 0 && (
                      <Estornar
                        reservaId={reservaId}
                        pagamentoId={p.id}
                        restante={disponivel}
                        somenteTotal={p.forma === "cartao_credito" && (p.parcelas ?? 1) > 1}
                        chave={randomUUID()}
                      />
                    )}
                    {pode("comprovantes.emitir") && p.valor > 0 && (
                      <EmitirComprovante reservaId={reservaId} pagamentoId={p.id} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Tabela>
      )}

      {pode("pagamentos.registrar") && conta.saldo > 0 && (
        <div className="rounded border border-linha bg-superficie p-4">
          <h3 className="mb-3 font-semibold">Registrar pagamento</h3>
          {/* Cada pagamento novo recria o formulário com outra chave contra duplo clique. */}
          <FormularioPagamento
            key={conta.pagamentos.length}
            reservaId={reservaId}
            saldo={conta.saldo}
            chave={randomUUID()}
          />
        </div>
      )}
      {pode("contas.lancar_extra") && <FormularioLancamento reservaId={reservaId} tipo="extra" />}
      {pode("contas.conceder_desconto") && <FormularioLancamento reservaId={reservaId} tipo="desconto" />}

      {pode("comprovantes.emitir") && (
        <div className="space-y-2">
          <EmitirComprovante reservaId={reservaId} />
          {comprovantes.length > 0 && (
            <ul className="text-sm">
              {comprovantes.map((c) => (
                <li key={c.id}>
                  <a href={`/comprovantes/${c.id}/pdf`} target="_blank" rel="noreferrer" className="underline">
                    {c.tipo === "pagamento" ? "Comprovante" : "Extrato"} nº {c.numero}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
