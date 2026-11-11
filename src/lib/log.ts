// O que é: grava erros no log do servidor, sem dados pessoais.
// Onde é usado: src/lib/acao.ts e src/instrumentation.ts.

// Remove do texto os valores enviados nas consultas ao banco.
// Drizzle inclui os valores da consulta na mensagem: "Failed query: ...\nparams: ...".
// Os valores podem ter várias linhas, então o corte vai até a pilha ou o fim do texto.
export function semParametros(texto: string): string {
  return texto.replace(/\nparams:[\s\S]*?(?=\n\s+at |$)/g, "\nparams: [omitidos]");
}

// Grava um erro no log, em JSON, com o código da ocorrência.
export function registrarErro(ocorrencia: string, erro: unknown): void {
  const e = erro instanceof Error ? erro : new Error(String(erro));
  console.error(
    JSON.stringify({
      nivel: "erro",
      ocorrencia,
      nome: e.name,
      codigo: (e.cause as { code?: string } | undefined)?.code,
      mensagem: semParametros(e.message),
      pilha: e.stack && semParametros(e.stack),
      em: new Date().toISOString(),
    }),
  );
}

// Remove dados sensíveis de um item enviado ao console.
function limpar(valor: unknown): unknown {
  if (typeof valor === "string") return semParametros(valor);
  if (valor instanceof Error) {
    const digest = (valor as { digest?: string }).digest;
    const texto = semParametros(valor.stack ?? `${valor.name}: ${valor.message}`);
    return digest ? `${texto}\ndigest: ${digest}` : texto;
  }
  return valor;
}

// Faz o console.error passar pela limpeza antes de escrever.
// Erros de página são escritos pelo próprio Next, sem passar por registrarErro.
export function instalarFiltroDeLog(alvo: Pick<Console, "error">): void {
  const original = alvo.error.bind(alvo);
  alvo.error = (...args: unknown[]) => original(...args.map(limpar));
}
