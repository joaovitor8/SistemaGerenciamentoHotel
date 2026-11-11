// O que é: funções de data no fuso de Brasília.
// Onde é usado: formatarDataHora na tela de auditoria. As demais entram com as reservas (fase 3).

export type DataISO = string; // 'AAAA-MM-DD'

const FUSO = "America/Sao_Paulo";
const DIA_MS = 86_400_000;

// Devolve a data de hoje em Brasília, no formato AAAA-MM-DD.
export function hojeBrasil(agora: Date = new Date()): DataISO {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

// Converte AAAA-MM-DD em número, para fazer contas sem influência do fuso.
function paraUTC(d: DataISO): number {
  const [ano, mes, dia] = d.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

// Soma ou subtrai dias de uma data.
export function adicionarDias(d: DataISO, n: number): DataISO {
  return new Date(paraUTC(d) + n * DIA_MS).toISOString().slice(0, 10);
}

// Lista as noites de uma estadia, sem incluir o dia da saída.
export function noitesEntre(entrada: DataISO, saida: DataISO): DataISO[] {
  const total = Math.round((paraUTC(saida) - paraUTC(entrada)) / DIA_MS);
  return Array.from({ length: Math.max(total, 0) }, (_, i) => adicionarDias(entrada, i));
}

// Converte AAAA-MM-DD para dd/mm/aaaa.
export function formatarData(d: DataISO): string {
  const [ano, mes, dia] = d.split("-");
  return `${dia}/${mes}/${ano}`;
}

// Mostra data e hora no horário de Brasília.
export function formatarDataHora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

// Diz se o texto é uma data AAAA-MM-DD que existe no calendário (recusa 30/02, por exemplo).
export function ehDataValida(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === texto;
}
