// O que é: o controle de envio usado em todos os formulários de dados.
// Onde é usado: formulários de login, troca de senha, usuários, perfis e hotel.

"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { ResultadoAcao } from "@/lib/acao";

type AcaoDeFormulario<T> = (
  estado: ResultadoAcao<T> | null,
  dados: FormData,
) => Promise<ResultadoAcao<T>>;

// Envia o formulário à ação de servidor e devolve o resultado para a tela.
// Padrão de todos os formulários. Com `<form action>`, o React limpa os campos depois
// de toda ação, inclusive quando ela volta com erro, e a pessoa perde o que digitou.
export function useFormulario<T>(
  acao: AcaoDeFormulario<T>,
  opcoes: { limparAoSalvar?: boolean; limparAoFalhar?: boolean } = {},
) {
  const { limparAoSalvar = false, limparAoFalhar = false } = opcoes;
  const [resultado, despachar, enviando] = useActionState(acao, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!resultado) return;
    if (resultado.ok ? limparAoSalvar : limparAoFalhar) ref.current?.reset();
  }, [resultado, limparAoSalvar, limparAoFalhar]);

  // Cancela o envio padrão do navegador e chama a ação.
  function onSubmit(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const dados = new FormData(evento.currentTarget);
    startTransition(() => despachar(dados));
  }

  return { resultado, enviando, form: { ref, onSubmit } };
}
