// O que é: as tabelas de alocações, reservas e noites no banco de dados.
// Onde é usado: reservas/alocacoes.ts, reservas/service.ts e "npm run db:gerar".

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { hospedes } from "@/modules/hospedes/schema";
import { quartos } from "@/modules/quartos/schema";

// Ocupação de um quarto num período, por reserva ou bloqueio de manutenção.
// A entrada conta e a saída não. A migration 0008 impede dois períodos ativos sobrepostos.
export const alocacoes = pgTable(
  "alocacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quartoId: uuid("quarto_id")
      .notNull()
      .references(() => quartos.id),
    entrada: date("entrada").notNull(),
    saida: date("saida").notNull(),
    tipo: text("tipo", { enum: ["reserva", "bloqueio"] }).notNull(),
    motivo: text("motivo"),
    ativa: boolean("ativa").notNull().default(true),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("alocacoes_datas", sql`${t.saida} > ${t.entrada}`)],
);

// Reservas. A situação segue o ciclo descrito em reservas/rules.ts.
export const reservas = pgTable(
  "reservas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titularId: uuid("titular_id")
      .notNull()
      .references(() => hospedes.id),
    quartoId: uuid("quarto_id")
      .notNull()
      .references(() => quartos.id),
    alocacaoId: uuid("alocacao_id")
      .notNull()
      .unique()
      .references(() => alocacoes.id),
    entrada: date("entrada").notNull(),
    saida: date("saida").notNull(),
    numeroHospedes: integer("numero_hospedes").notNull(),
    situacao: text("situacao", {
      enum: ["pendente", "confirmada", "em_hospedagem", "concluida", "cancelada", "nao_compareceu"],
    }).notNull(),
    observacoes: text("observacoes"),
    motivoEncerramento: text("motivo_encerramento"),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
  },
  (t) => [check("reservas_datas", sql`${t.saida} > ${t.entrada}`)],
);

// Valor de cada noite, gravado na criação. Mudar a tabela de preços depois não altera estas linhas.
export const reservaNoites = pgTable(
  "reserva_noites",
  {
    reservaId: uuid("reserva_id")
      .notNull()
      .references(() => reservas.id, { onDelete: "cascade" }),
    data: date("data").notNull(),
    valor: integer("valor").notNull(),
  },
  (t) => [primaryKey({ columns: [t.reservaId, t.data] })],
);
