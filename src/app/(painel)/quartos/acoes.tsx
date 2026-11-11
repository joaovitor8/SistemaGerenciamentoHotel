// O que é: os botões de cada cartão do painel de quartos.
// Onde é usado: quartos/page.tsx.

"use client";

import { useState } from "react";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { bloquearAcao, encerrarBloqueioAcao, marcarLimpoAcao, marcarSujoAcao } from "./actions";

// Um botão que envia o id do quarto para uma ação.
function BotaoDoQuarto({
  acao,
  quartoId,
  rotulo,
}: {
  acao: typeof marcarLimpoAcao;
  quartoId: string;
  rotulo: string;
}) {
  const { resultado, enviando, form } = useFormulario(acao);
  return (
    <form {...form}>
      <input type="hidden" name="quartoId" value={quartoId} />
      <BotaoEnviar variante="secundario" enviando={enviando} className="w-full sm:min-h-11">
        {rotulo}
      </BotaoEnviar>
      <AvisoResultado resultado={resultado} />
    </form>
  );
}

// Libera o quarto depois da limpeza.
export function MarcarLimpo({ quartoId }: { quartoId: string }) {
  return <BotaoDoQuarto acao={marcarLimpoAcao} quartoId={quartoId} rotulo="Marcar como limpo" />;
}

// Coloca o quarto em limpeza.
export function MarcarSujo({ quartoId }: { quartoId: string }) {
  return <BotaoDoQuarto acao={marcarSujoAcao} quartoId={quartoId} rotulo="Precisa de limpeza" />;
}

// Encerra a manutenção em andamento ou cancela uma que ainda vai começar.
export function EncerrarManutencao({
  bloqueioId,
  rotulo = "Encerrar manutenção",
}: {
  bloqueioId: string;
  rotulo?: string;
}) {
  const { resultado, enviando, form } = useFormulario(encerrarBloqueioAcao);
  return (
    <form {...form}>
      <input type="hidden" name="bloqueioId" value={bloqueioId} />
      <BotaoEnviar variante="secundario" enviando={enviando} className="w-full sm:min-h-11">
        {rotulo}
      </BotaoEnviar>
      <AvisoResultado resultado={resultado} />
    </form>
  );
}

// Abre o formulário para bloquear o quarto por um período.
export function Bloquear({ quartoId, hoje }: { quartoId: string; hoje: string }) {
  const [aberto, setAberto] = useState(false);
  const { resultado: r, enviando, form } = useFormulario(bloquearAcao);
  if (!aberto)
    return (
      <Botao variante="secundario" className="w-full sm:min-h-11" onClick={() => setAberto(true)}>
        Bloquear para manutenção
      </Botao>
    );
  return (
    <form {...form} className="space-y-2">
      <input type="hidden" name="quartoId" value={quartoId} />
      <AvisoResultado resultado={r} />
      <CampoForm rotulo="Início" name="inicio" type="date" defaultValue={hoje} erro={erroDoCampo(r, "inicio")} required />
      <CampoForm rotulo="Último dia" name="fim" type="date" defaultValue={hoje} erro={erroDoCampo(r, "fim")} required />
      <CampoForm rotulo="Motivo" name="motivo" erro={erroDoCampo(r, "motivo")} required />
      <div className="flex gap-2">
        <BotaoEnviar enviando={enviando}>Bloquear</BotaoEnviar>
        <Botao variante="secundario" onClick={() => setAberto(false)}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}
