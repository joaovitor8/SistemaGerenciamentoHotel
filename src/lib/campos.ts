// O que é: lê os campos de um formulário enviado a uma ação de servidor.
// Onde é usado: actions.ts das telas de hóspedes, categorias, quartos, tarifas e auditoria.

import { parseBRL } from "./dinheiro";

// Lê um campo como texto. Campo ausente vira texto vazio.
export function lerTexto(dados: FormData, nome: string): string {
  return String(dados.get(nome) ?? "");
}

// Lê um campo como número. Vazio vira NaN, para a validação apontar o campo.
export function lerNumero(dados: FormData, nome: string): number {
  const texto = lerTexto(dados, nome).trim();
  return texto === "" ? Number.NaN : Number(texto);
}

// Lê um valor em reais e devolve centavos. Vazio vira null.
export function lerValor(dados: FormData, nome: string): number | null {
  const texto = lerTexto(dados, nome).trim();
  return texto === "" ? null : parseBRL(texto, nome);
}

// Lê o número da página da URL. Qualquer valor estranho vira a página 1.
export function lerPagina(texto: string | undefined): number {
  const numero = Number(texto);
  return Number.isSafeInteger(numero) && numero >= 1 ? numero : 1;
}

// Aceita só um caminho deste site (como "/q/abc"), para redirecionar sem levar a outro domínio.
// Recusa caracteres de controle: o navegador apaga tab e quebra de linha, e "/\t/x.com" viraria "//x.com".
export function caminhoInterno(texto: string | undefined): string {
  return texto && /^\/(?![/\\])[^\x00-\x1f\x7f]*$/.test(texto) ? texto : "/";
}
