// O que é: regra pura do saldo do caixa.
// Onde é usado: caixa/service.ts.

// Saldo físico esperado: valor inicial mais a soma dos movimentos (entradas positivas, saídas negativas).
export function saldoEsperado(valorInicial: number, movimentos: { valor: number }[]): number {
  return movimentos.reduce((soma, m) => soma + m.valor, valorInicial);
}
