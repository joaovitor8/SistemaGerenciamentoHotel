// O que é: a coleção de hóspedes (arquivo dados/hospedes.json).
// Onde é usado: hospedes/service.ts, reservas, hospedagens, relatorios e lgpd.

import { colecao } from "@/lib/db/colecao";

export const hospedes = colecao<{
  id: string;
  nome: string;
  cpf: string | null;
  passaporte: string | null;
  nascimento: string | null;
  nacionalidade: string;
  sexo: string | null;
  profissao: string | null;
  telefone: string | null;
  email: string | null;
  cep: string | null;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  pais: string | null;
  procedencia: string | null;
  destino: string | null;
  anonimizadoEm: Date | null;
  criadoEm: Date;
}>("hospedes", {
  datas: ["anonimizadoEm", "criadoEm"],
  padroes: () => ({
    cpf: null,
    passaporte: null,
    nascimento: null,
    sexo: null,
    profissao: null,
    telefone: null,
    email: null,
    cep: null,
    endereco: null,
    cidade: null,
    uf: null,
    pais: null,
    procedencia: null,
    destino: null,
    anonimizadoEm: null,
    criadoEm: new Date(),
  }),
  unicos: [{ nome: "hospedes_cpf_unico", campos: ["cpf"] }],
});
