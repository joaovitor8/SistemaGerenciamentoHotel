// O que é: os formulários do caixa.
// Onde é usado: financeiro/caixa/page.tsx.

"use client";

import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { abrirCaixaAcao, fecharCaixaAcao, movimentoAcao } from "./actions";

// Abre o caixa.
export function AbrirCaixa() {
  const { resultado: r, enviando, form } = useFormulario(abrirCaixaAcao);
  return (
    <form {...form} className="flex flex-wrap items-end gap-3">
      <div className="w-full">
        <AvisoResultado resultado={r} />
      </div>
      <CampoForm rotulo="Valor inicial" name="valorInicial" inputMode="decimal" placeholder="R$ 0,00" erro={erroDoCampo(r, "valorInicial")} required />
      <BotaoEnviar enviando={enviando}>Abrir caixa</BotaoEnviar>
    </form>
  );
}

// Sangria (retirada) ou reforço (entrada de troco).
export function Movimento({ tipo }: { tipo: "sangria" | "reforco" }) {
  const { resultado: r, enviando, form } = useFormulario(movimentoAcao, { limparAoSalvar: true });
  const nome = tipo === "sangria" ? "sangria" : "reforço";
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="tipo" value={tipo} />
      <AvisoResultado resultado={r} />
      <CampoForm rotulo={`Valor da ${nome}`} name="valor" inputMode="decimal" erro={erroDoCampo(r, "valor")} required />
      <CampoForm rotulo={`Motivo da ${nome}`} name="motivo" erro={erroDoCampo(r, "motivo")} required />
      <BotaoEnviar variante="secundario" enviando={enviando}>
        {tipo === "sangria" ? "Registrar sangria" : "Registrar reforço"}
      </BotaoEnviar>
    </form>
  );
}

// Fecha o caixa com o valor contado, depois de confirmar.
export function FecharCaixa({ turnoId }: { turnoId: string }) {
  const { resultado: r, enviando, form } = useFormulario(fecharCaixaAcao);
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="turnoId" value={turnoId} />
      <AvisoResultado resultado={r} />
      <CampoForm rotulo="Valor contado" name="valorContado" inputMode="decimal" erro={erroDoCampo(r, "valorContado")} required />
      <Confirmar
        rotulo="Fechar caixa"
        titulo="Fechar o caixa?"
        descricao="O turno fechado não pode mais ser alterado. A diferença entre o esperado e o contado fica registrada."
        formulario={form.ref}
        enviando={enviando}
        variante="primario"
      />
    </form>
  );
}
