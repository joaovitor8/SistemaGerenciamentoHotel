// O que é: as coleções de temporadas e seus valores (arquivos dados/<nome>.json).
// Onde é usado: tarifas/service.ts e reservas.

import { colecao } from "@/lib/db/colecao";

export const temporadas = colecao<{ id: string; nome: string; inicio: string; fim: string; criadoEm: Date }>(
  "temporadas",
  { datas: ["criadoEm"], padroes: () => ({ criadoEm: new Date() }) },
);

export const temporadaValores = colecao<{ temporadaId: string; categoriaId: string; valor: number }>(
  "temporada_valores",
  { chave: ["temporadaId", "categoriaId"] },
);
