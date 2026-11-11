// O que é: monta arquivos CSV que abrem direito no Excel em português.
// Onde é usado: rota /relatorios/[tipo]/csv.

// Escapa uma célula: aspas quando precisa e apóstrofo antes do que o Excel leria como fórmula.
// Só ficam sem apóstrofo os negativos que são número ou dinheiro inteiros ("-10", "-R$ 5,00").
function celula(texto: string): string {
  const negativo = /^-(R\$\s?)?[\d.,]+$/u.test(texto);
  const seguro = /^[=+@\t\r]/.test(texto) || (texto.startsWith("-") && !negativo) ? `'${texto}` : texto;
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

// CSV com BOM (acentos), ponto e vírgula (Excel pt-BR) e quebras CRLF.
export function gerarCSV<T>(colunas: { titulo: string; valor: (l: T) => string }[], linhas: T[]): string {
  const linha = (valores: string[]) => valores.map(celula).join(";");
  return (
    "﻿" +
    [linha(colunas.map((c) => c.titulo)), ...linhas.map((l) => linha(colunas.map((c) => c.valor(l))))].join("\r\n") +
    "\r\n"
  );
}
