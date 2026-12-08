// O que é: as coleções de hospedagens e acompanhantes (arquivos dados/<nome>.json).
// Onde é usado: hospedagens/service.ts, relatorios e lgpd.

import { colecao } from "@/lib/db/colecao";

export const hospedagens = colecao<{
  id: string;
  reservaId: string;
  checkinEm: Date;
  checkinPor: string | null;
  checkoutEm: Date | null;
  checkoutPor: string | null;
}>("hospedagens", {
  datas: ["checkinEm", "checkoutEm"],
  padroes: () => ({ checkinEm: new Date(), checkinPor: null, checkoutEm: null, checkoutPor: null }),
  unicos: [{ nome: "hospedagens_reserva_id_unique", campos: ["reservaId"] }],
});

export const hospedagemAcompanhantes = colecao<{
  id: string;
  hospedagemId: string;
  nome: string;
  documento: string | null;
  nascimento: string | null;
}>("hospedagem_acompanhantes", { padroes: () => ({ documento: null, nascimento: null }) });
