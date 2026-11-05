import { sql } from "drizzle-orm";
import { check, integer, pgTable, text } from "drizzle-orm/pg-core";

export const hotel = pgTable(
  "hotel",
  {
    id: integer("id").primaryKey().default(1),
    nome: text("nome").notNull().default(""),
    documento: text("documento").notNull().default(""),
    telefone: text("telefone").notNull().default(""),
    email: text("email").notNull().default(""),
    endereco: text("endereco").notNull().default(""),
    horarioCheckin: text("horario_checkin").notNull().default("14:00"),
    horarioCheckout: text("horario_checkout").notNull().default("12:00"),
    regras: text("regras").notNull().default(""),
    wifiRede: text("wifi_rede").notNull().default(""),
    wifiSenha: text("wifi_senha").notNull().default(""),
    prazoGuardaAnos: integer("prazo_guarda_anos").notNull().default(5),
  },
  (t) => [check("hotel_linha_unica", sql`${t.id} = 1`)],
);
