// O que é: as tabelas de categorias e quartos no banco de dados.
// Onde é usado: quartos/service.ts e "npm run db:gerar".

import { boolean, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Tipos de quarto, com capacidade e diária base em centavos.
export const categorias = pgTable("categorias", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull().unique(),
  capacidade: integer("capacidade").notNull(),
  valorBase: integer("valor_base").notNull(),
  ativa: boolean("ativa").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

// Quartos do hotel. A situação gravada só diz se precisa de limpeza.
export const quartos = pgTable("quartos", {
  id: uuid("id").primaryKey().defaultRandom(),
  numero: text("numero").notNull().unique(),
  categoriaId: uuid("categoria_id")
    .notNull()
    .references(() => categorias.id),
  situacao: text("situacao", { enum: ["livre", "limpeza"] }).notNull().default("livre"),
  codigoQr: text("codigo_qr").notNull().unique(),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});
