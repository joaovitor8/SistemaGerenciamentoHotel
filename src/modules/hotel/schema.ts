// O que é: a coleção com os dados do hotel (arquivo dados/hotel.json, sempre um registro com id 1).
// Onde é usado: hotel/service.ts.

import { colecao } from "@/lib/db/colecao";

export const hotel = colecao<{
  id: number;
  nome: string;
  documento: string;
  telefone: string;
  email: string;
  endereco: string;
  horarioCheckin: string;
  horarioCheckout: string;
  regras: string;
  wifiRede: string;
  wifiSenha: string;
  prazoGuardaAnos: number;
}>("hotel", {
  padroes: () => ({
    id: 1,
    nome: "",
    documento: "",
    telefone: "",
    email: "",
    endereco: "",
    horarioCheckin: "14:00",
    horarioCheckout: "12:00",
    regras: "",
    wifiRede: "",
    wifiSenha: "",
    prazoGuardaAnos: 5,
  }),
  // Sempre um registro só.
  unicos: [{ nome: "hotel_linha_unica", campos: [] }],
});
