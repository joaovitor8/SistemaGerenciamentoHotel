// O que é: grava erros no log do servidor.
// Onde é usado: src/lib/acao.ts.

// Grava um erro no log, em JSON, com o código da ocorrência.
export function registrarErro(ocorrencia: string, erro: unknown): void {
  const e = erro instanceof Error ? erro : new Error(String(erro));
  console.error(
    JSON.stringify({
      nivel: "erro",
      ocorrencia,
      nome: e.name,
      codigo: (e.cause as { code?: string } | undefined)?.code,
      mensagem: e.message,
      pilha: e.stack,
      em: new Date().toISOString(),
    }),
  );
}
