// O que é: os formulários de despesas.
// Onde é usado: financeiro/despesas/page.tsx.

"use client";

import { useState } from "react";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { categoriaDespesaAcao, criarDespesaAcao, pagarDespesaAcao } from "./actions";

const FORMAS = [
  ["dinheiro", "Dinheiro"],
  ["pix", "PIX"],
  ["boleto", "Boleto"],
  ["transferencia", "Transferência"],
  ["cartao_debito", "Cartão de débito"],
  ["cartao_credito", "Cartão de crédito"],
] as const;

// Forma de pagamento e a opção de tirar o dinheiro do caixa.
function CamposPagamento({ erro }: { erro?: string }) {
  return (
    <>
      <CampoSelecao rotulo="Forma de pagamento" name="forma" defaultValue="pix">
        {FORMAS.map(([valor, nome]) => (
          <option key={valor} value={valor}>
            {nome}
          </option>
        ))}
      </CampoSelecao>
      <label className="flex min-h-8 items-center gap-2 text-sm">
        <input type="checkbox" name="doCaixa" className="size-4 accent-pinho" />
        Pago com dinheiro do caixa
      </label>
      {erro && <p className="text-sm text-perigo">{erro}</p>}
    </>
  );
}

// Cria uma categoria de despesa.
export function NovaCategoria() {
  const { resultado: r, enviando, form } = useFormulario(categoriaDespesaAcao, { limparAoSalvar: true });
  return (
    <form {...form} className="flex flex-wrap items-end gap-2">
      <div className="w-full">
        <AvisoResultado resultado={r} />
      </div>
      <CampoForm rotulo="Nova categoria" name="nome" erro={erroDoCampo(r, "nome")} required />
      <BotaoEnviar variante="secundario" enviando={enviando}>
        Criar categoria
      </BotaoEnviar>
    </form>
  );
}

// Registra uma despesa.
export function NovaDespesa({ categorias, hoje }: { categorias: { id: string; nome: string }[]; hoje: string }) {
  const { resultado: r, enviando, form } = useFormulario(criarDespesaAcao, { limparAoSalvar: true });
  const [paga, setPaga] = useState(false);
  return (
    <form {...form} className="max-w-3xl space-y-3">
      <AvisoResultado resultado={r} sucesso="Despesa registrada." />
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelecao rotulo="Categoria" name="categoriaId" defaultValue="" erro={erroDoCampo(r, "categoriaId")} required>
          <option value="" disabled>
            Selecione
          </option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </CampoSelecao>
        <CampoForm rotulo="Descrição" name="descricao" erro={erroDoCampo(r, "descricao")} required />
        <CampoForm rotulo="Valor" name="valor" inputMode="decimal" erro={erroDoCampo(r, "valor")} required />
        <CampoForm rotulo="Data" name="data" type="date" defaultValue={hoje} erro={erroDoCampo(r, "data")} required />
        <CampoSelecao rotulo="Situação" name="situacao" value={paga ? "paga" : "a_pagar"} onChange={(e) => setPaga(e.target.value === "paga")}>
          <option value="a_pagar">A pagar</option>
          <option value="paga">Paga</option>
        </CampoSelecao>
        {paga && <CamposPagamento erro={erroDoCampo(r, "doCaixa") ?? erroDoCampo(r, "forma")} />}
      </div>
      <BotaoEnviar enviando={enviando}>Registrar despesa</BotaoEnviar>
    </form>
  );
}

// Marca uma despesa a pagar como paga.
export function PagarDespesa({ id }: { id: string }) {
  const [aberto, setAberto] = useState(false);
  const { resultado: r, enviando, form } = useFormulario(pagarDespesaAcao);
  if (!aberto)
    return (
      <Botao variante="secundario" onClick={() => setAberto(true)}>
        Pagar
      </Botao>
    );
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <AvisoResultado resultado={r} />
      <CamposPagamento erro={erroDoCampo(r, "doCaixa")} />
      <BotaoEnviar enviando={enviando}>Confirmar pagamento</BotaoEnviar>
    </form>
  );
}
