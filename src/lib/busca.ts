// O que é: prepara textos para busca sem diferenciar acentos e maiúsculas (como o unaccent + ilike do Postgres).
// Onde é usado: nas buscas dos serviços.

export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
