// O que é: a tabela de hóspedes no banco de dados, com os campos da FNRH.
// Onde é usado: hospedes/service.ts e "npm run db:gerar".

import { sql } from "drizzle-orm";
import { date, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

// Hóspedes. O CPF é único quando informado e fica gravado só com números.
export const hospedes = pgTable(
  "hospedes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    cpf: text("cpf"),
    passaporte: text("passaporte"),
    nascimento: date("nascimento"),
    nacionalidade: text("nacionalidade").notNull(),
    sexo: text("sexo"),
    profissao: text("profissao"),
    telefone: text("telefone"),
    email: text("email"),
    cep: text("cep"),
    endereco: text("endereco"),
    cidade: text("cidade"),
    uf: text("uf"),
    pais: text("pais"),
    procedencia: text("procedencia"),
    destino: text("destino"),
    anonimizadoEm: timestamp("anonimizado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("hospedes_cpf_unico").on(t.cpf).where(sql`${t.cpf} is not null`)],
);
