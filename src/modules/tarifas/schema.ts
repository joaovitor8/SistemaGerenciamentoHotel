// O que é: as tabelas de temporadas e seus valores por categoria.
// Onde é usado: tarifas/service.ts e "npm run db:gerar".

import { sql } from "drizzle-orm";
import { check, date, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { categorias } from "@/modules/quartos/schema";

// Períodos de preço especial. O início e o fim entram no período.
// A migration 0006 impede duas temporadas no mesmo dia.
export const temporadas = pgTable(
  "temporadas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    inicio: date("inicio").notNull(),
    fim: date("fim").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("temporadas_datas", sql`${t.fim} >= ${t.inicio}`)],
);

// Diária de cada categoria dentro de uma temporada.
export const temporadaValores = pgTable(
  "temporada_valores",
  {
    temporadaId: uuid("temporada_id")
      .notNull()
      .references(() => temporadas.id, { onDelete: "cascade" }),
    categoriaId: uuid("categoria_id")
      .notNull()
      .references(() => categorias.id),
    valor: integer("valor").notNull(),
  },
  (t) => [primaryKey({ columns: [t.temporadaId, t.categoriaId] })],
);
