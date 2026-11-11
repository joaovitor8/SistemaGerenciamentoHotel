// O que é: as contas puras dos indicadores de ocupação.
// Onde é usado: relatorios/service.ts e relatorios/dashboard.ts.

// Ocupação = noites vendidas ÷ (quartos × dias). Zero quando não há quartos ou dias.
export function taxaOcupacao(noitesVendidas: number, quartos: number, dias: number): number {
  const capacidade = quartos * dias;
  return capacidade > 0 ? noitesVendidas / capacidade : 0;
}

// Diária média = soma das noites ÷ noites vendidas, em centavos. Zero sem noites.
export function diariaMedia(somaNoites: number, noitesVendidas: number): number {
  return noitesVendidas > 0 ? Math.round(somaNoites / noitesVendidas) : 0;
}
