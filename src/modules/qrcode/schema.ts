// O que é: a tabela dos links que o hóspede abre pelo QR Code.
// Onde é usado: qrcode/service.ts e "npm run db:gerar".

import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { reservas } from "@/modules/reservas/schema";

// Link público da reserva. Só um ativo por reserva; revogar cria espaço para outro.
export const linksHospede = pgTable(
  "links_hospede",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservaId: uuid("reserva_id")
      .notNull()
      .references(() => reservas.id),
    token: text("token").notNull().unique(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    revogadoEm: timestamp("revogado_em", { withTimezone: true }),
  },
  (t) => [uniqueIndex("links_um_ativo_por_reserva").on(t.reservaId).where(sql`${t.revogadoEm} is null`)],
);
