// O que é: as coleções de categorias e quartos (arquivos dados/<nome>.json).
// Onde é usado: quartos/service.ts, reservas, tarifas e relatorios.

import { colecao } from "@/lib/db/colecao";

export const categorias = colecao<{
  id: string;
  nome: string;
  capacidade: number;
  valorBase: number;
  ativa: boolean;
  criadoEm: Date;
}>("categorias", {
  datas: ["criadoEm"],
  padroes: () => ({ ativa: true, criadoEm: new Date() }),
  unicos: [{ nome: "categorias_nome_unique", campos: ["nome"] }],
});

export const quartos = colecao<{
  id: string;
  numero: string;
  categoriaId: string;
  situacao: "livre" | "limpeza";
  codigoQr: string;
  ativo: boolean;
  criadoEm: Date;
}>("quartos", {
  datas: ["criadoEm"],
  padroes: () => ({ situacao: "livre", ativo: true, criadoEm: new Date() }),
  unicos: [
    { nome: "quartos_numero_unique", campos: ["numero"] },
    { nome: "quartos_codigo_qr_unique", campos: ["codigoQr"] },
  ],
});
