// O que é: as tabelas de hospedagens (check-in e check-out) e acompanhantes.
// Onde é usado: hospedagens/service.ts e "npm run db:gerar".

import { date, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { reservas } from "@/modules/reservas/schema";

// Uma estadia de fato: começa no check-in e termina no check-out. Uma por reserva.
export const hospedagens = pgTable("hospedagens", {
  id: uuid("id").primaryKey().defaultRandom(),
  reservaId: uuid("reserva_id")
    .notNull()
    .unique()
    .references(() => reservas.id),
  checkinEm: timestamp("checkin_em", { withTimezone: true }).notNull().defaultNow(),
  checkinPor: uuid("checkin_por"),
  checkoutEm: timestamp("checkout_em", { withTimezone: true }),
  checkoutPor: uuid("checkout_por"),
});

// Pessoas que acompanham o titular na hospedagem.
export const hospedagemAcompanhantes = pgTable("hospedagem_acompanhantes", {
  id: uuid("id").primaryKey().defaultRandom(),
  hospedagemId: uuid("hospedagem_id")
    .notNull()
    .references(() => hospedagens.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  documento: text("documento"),
  nascimento: date("nascimento"),
});
