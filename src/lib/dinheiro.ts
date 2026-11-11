// O que é: converte valores entre o formato em reais e centavos inteiros.
// Onde é usado: src/lib/campos.ts e as telas de categorias e tarifas.

import { ErroValidacao } from "./erros";

const COM_MILHAR = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/;
const SEM_MILHAR = /^\d+(,\d{1,2})?$/;
const PONTO_DECIMAL = /^\d+\.\d{1,2}$/;

// Converte um texto como "R$ 1.234,56" em centavos (123456).
// O nome do campo vai no erro, para a tela marcar o campo certo.
export function parseBRL(texto: string, campo = "valor"): number {
  const limpo = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  const negativo = limpo.startsWith("-");
  const numero = negativo ? limpo.slice(1) : limpo;

  let normalizado: string;
  if (COM_MILHAR.test(numero)) normalizado = numero.replace(/\./g, "").replace(",", ".");
  else if (SEM_MILHAR.test(numero)) normalizado = numero.replace(",", ".");
  else if (PONTO_DECIMAL.test(numero)) normalizado = numero;
  else throw new ErroValidacao({ [campo]: "Valor inválido" });

  const [inteiro, decimal = ""] = normalizado.split(".");
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));
  return negativo ? -centavos : centavos;
}

// Maior valor aceito, em centavos: R$ 1.000.000,00. Também protege o limite das colunas integer.
export const VALOR_MAXIMO = 100_000_000;

// Converte centavos em texto, como "R$ 1.234,56".
export function formatarBRL(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    centavos / 100,
  );
}
