export type DataISO = string; // 'AAAA-MM-DD'

const FUSO = "America/Sao_Paulo";
const DIA_MS = 86_400_000;

export function hojeBrasil(agora: Date = new Date()): DataISO {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

function paraUTC(d: DataISO): number {
  const [ano, mes, dia] = d.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

export function adicionarDias(d: DataISO, n: number): DataISO {
  return new Date(paraUTC(d) + n * DIA_MS).toISOString().slice(0, 10);
}

export function noitesEntre(entrada: DataISO, saida: DataISO): DataISO[] {
  const total = Math.round((paraUTC(saida) - paraUTC(entrada)) / DIA_MS);
  return Array.from({ length: Math.max(total, 0) }, (_, i) => adicionarDias(entrada, i));
}

export function formatarData(d: DataISO): string {
  const [ano, mes, dia] = d.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function formatarDataHora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}
