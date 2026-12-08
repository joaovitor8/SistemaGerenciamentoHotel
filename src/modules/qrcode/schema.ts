// O que é: a coleção dos links do hóspede (arquivo dados/links_hospede.json).
// Onde é usado: qrcode/service.ts e lgpd.

import { colecao } from "@/lib/db/colecao";

export const linksHospede = colecao<{
  id: string;
  reservaId: string;
  token: string;
  criadoEm: Date;
  revogadoEm: Date | null;
}>("links_hospede", {
  datas: ["criadoEm", "revogadoEm"],
  padroes: () => ({ criadoEm: new Date(), revogadoEm: null }),
  unicos: [
    { nome: "links_hospede_token_unique", campos: ["token"] },
    { nome: "links_um_ativo_por_reserva", campos: ["reservaId"], quando: (l) => l.revogadoEm === null },
  ],
});
