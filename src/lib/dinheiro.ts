// O que é: converte valores entre o formato em reais e centavos inteiros.
// Onde é usado: ainda sem uso nas telas. Entra com as tarifas (fase 2).

import { ErroValidacao } from "./erros";

const COM_MILHAR = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/;
const SEM_MILHAR = /^\d+(,\d{1,2})?$/;
const PONTO_DECIMAL = /^\d+\.\d{1,2}$/;

// Converte um texto como "R$ 1.234,56" em centavos (123456).
export function parseBRL(texto: string): number {
  const limpo = texto.replace(/R\$/gi, "").replace(/\s/g, "");
  const negativo = limpo.startsWith("-");
  const numero = negativo ? limpo.slice(1) : limpo;

  let normalizado: string;
  if (COM_MILHAR.test(numero)) normalizado = numero.replace(/\./g, "").replace(",", ".");
  else if (SEM_MILHAR.test(numero)) normalizado = numero.replace(",", ".");
  else if (PONTO_DECIMAL.test(numero)) normalizado = numero;
  else throw new ErroValidacao({ valor: "Valor inválido" });

  const [inteiro, decimal = ""] = normalizado.split(".");
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));
  return negativo ? -centavos : centavos;
}

// Converte centavos em texto, como "R$ 1.234,56".
export function formatarBRL(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    centavos / 100,
  );
}
