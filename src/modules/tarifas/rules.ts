// O que é: regra pura do valor de cada noite.
// Onde é usado: tarifas/service.ts.

import type { DataISO } from "@/lib/datas";

// Valor da noite: o da temporada que cobre a data, ou o valor base da categoria.
export function valorDaNoite(
  data: DataISO,
  valorBase: number,
  temporadas: { inicio: DataISO; fim: DataISO; valor: number }[],
): number {
  const temporada = temporadas.find((t) => t.inicio <= data && data <= t.fim);
  return temporada ? temporada.valor : valorBase;
}
