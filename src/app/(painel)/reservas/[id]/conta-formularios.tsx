// O que é: os formulários da conta: extra, desconto, pagamento, estorno e comprovante.
// Onde é usado: reservas/[id]/conta.tsx.

"use client";

import { useState } from "react";
import { formatarBRL, parseBRL } from "@/lib/dinheiro";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { comprovanteAcao, descontoAcao, estornoAcao, lancarExtraAcao, pagamentoAcao } from "./conta-actions";

// Extra ou desconto: descrição e valor.
export function FormularioLancamento({ reservaId, tipo }: { reservaId: string; tipo: "extra" | "desconto" }) {
  const acao = tipo === "extra" ? lancarExtraAcao : descontoAcao;
  const { resultado: r, enviando, form } = useFormulario(acao, { limparAoSalvar: true });
  return (
    <form {...form} className="grid items-end gap-2 sm:grid-cols-[1fr_9rem_auto]">
      <input type="hidden" name="reservaId" value={reservaId} />
      <div className="sm:col-span-3">
        <AvisoResultado resultado={r} />
      </div>
      <CampoForm rotulo={`Descrição do ${tipo}`} name="descricao" erro={erroDoCampo(r, "descricao")} required />
      <CampoForm rotulo={`Valor do ${tipo}`} name="valor" inputMode="decimal" erro={erroDoCampo(r, "valor")} required />
      <BotaoEnviar variante="secundario" enviando={enviando}>
        {tipo === "extra" ? "Lançar extra" : "Conceder desconto"}
      </BotaoEnviar>
    </form>
  );
}

// Registra um pagamento. Em dinheiro, calcula o troco; no crédito, pede parcelas e taxa.
export function FormularioPagamento({ reservaId, saldo, chave }: { reservaId: string; saldo: number; chave: string }) {
  const { resultado: r, enviando, form } = useFormulario(pagamentoAcao);
  const [forma, setForma] = useState("pix");
  const [valor, setValor] = useState(saldo > 0 ? formatarBRL(saldo) : "");
  const [recebido, setRecebido] = useState("");
  const centavos = (texto: string) => {
    try {
      return texto.trim() ? parseBRL(texto) : null;
    } catch {
      return null;
    }
  };
  const troco = (centavos(recebido) ?? 0) - (centavos(valor) ?? 0);
  return (
    <form {...form} className="space-y-3">
      <input type="hidden" name="reservaId" value={reservaId} />
      <input type="hidden" name="chave" value={chave} />
      <AvisoResultado resultado={r} />
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelecao rotulo="Forma de pagamento" name="forma" value={forma} onChange={(e) => setForma(e.target.value)}>
          <option value="pix">PIX</option>
          <option value="dinheiro">Dinheiro</option>
          <option value="cartao_debito">Cartão de débito</option>
          <option value="cartao_credito">Cartão de crédito</option>
        </CampoSelecao>
        <CampoForm
          rotulo="Valor do pagamento"
          name="valor"
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          erro={erroDoCampo(r, "valor")}
          required
        />
        {forma === "dinheiro" && (
          <div>
            <CampoForm
              rotulo="Recebido do hóspede"
              inputMode="decimal"
              value={recebido}
              onChange={(e) => setRecebido(e.target.value)}
              ajuda="Opcional. Só para calcular o troco."
            />
            {troco > 0 && <p className="mt-1 text-sm font-semibold">Troco: {formatarBRL(troco)}</p>}
          </div>
        )}
        {forma === "cartao_credito" && (
          <>
            <CampoForm rotulo="Parcelas" name="parcelas" type="number" min={1} max={12} defaultValue={1} erro={erroDoCampo(r, "parcelas")} />
            <CampoForm
              rotulo="Taxa da maquininha (%)"
              name="taxa"
              inputMode="decimal"
              placeholder="0,00"
              ajuda="Opcional. Usada para prever o valor líquido."
              erro={erroDoCampo(r, "taxa")}
            />
          </>
        )}
        {forma.startsWith("cartao") && <CampoForm rotulo="Código de autorização" name="autorizacao" ajuda="Opcional." />}
      </div>
      <BotaoEnviar enviando={enviando}>Registrar pagamento</BotaoEnviar>
    </form>
  );
}

// Estorno de um pagamento: abre o formulário com motivo e pede confirmação.
export function Estornar({
  reservaId,
  pagamentoId,
  restante,
  somenteTotal,
  chave,
}: {
  reservaId: string;
  pagamentoId: string;
  restante: number;
  somenteTotal: boolean;
  chave: string;
}) {
  const [aberto, setAberto] = useState(false);
  const { resultado: r, enviando, form } = useFormulario(estornoAcao);
  if (!aberto)
    return (
      <Botao variante="secundario" onClick={() => setAberto(true)}>
        Estornar
      </Botao>
    );
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="reservaId" value={reservaId} />
      <input type="hidden" name="pagamentoId" value={pagamentoId} />
      <input type="hidden" name="chave" value={chave} />
      <AvisoResultado resultado={r} />
      {!somenteTotal && (
        <CampoForm
          rotulo="Valor do estorno"
          name="valor"
          inputMode="decimal"
          defaultValue={formatarBRL(restante)}
          erro={erroDoCampo(r, "valor")}
        />
      )}
      <CampoForm rotulo="Motivo do estorno" name="motivo" erro={erroDoCampo(r, "motivo")} required />
      <Confirmar
        rotulo="Confirmar estorno"
        titulo="Estornar este pagamento?"
        descricao="O estorno entra na conta como valor devolvido e fica registrado na auditoria. Em dinheiro, sai do caixa."
        formulario={form.ref}
        enviando={enviando}
      />
    </form>
  );
}

// Emite o extrato da conta ou o comprovante de um pagamento.
export function EmitirComprovante({ reservaId, pagamentoId }: { reservaId: string; pagamentoId?: string }) {
  const { resultado, enviando, form } = useFormulario(comprovanteAcao);
  return (
    <form {...form}>
      <input type="hidden" name="reservaId" value={reservaId} />
      {pagamentoId && <input type="hidden" name="pagamentoId" value={pagamentoId} />}
      <BotaoEnviar variante="secundario" enviando={enviando}>
        {pagamentoId ? "Emitir comprovante" : "Emitir extrato"}
      </BotaoEnviar>
      <AvisoResultado resultado={resultado} />
    </form>
  );
}
