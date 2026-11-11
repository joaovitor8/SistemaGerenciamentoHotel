// O que é: as tabelas de turnos e movimentos do caixa.
// Onde é usado: caixa/service.ts, caixa/despesas.ts e "npm run db:gerar".

import { boolean, date, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Um turno do caixa físico da recepção. A migration 0011 permite só um aberto por vez.
export const caixaTurnos = pgTable("caixa_turnos", {
  id: uuid("id").primaryKey().defaultRandom(),
  abertoPor: uuid("aberto_por").notNull(),
  abertoEm: timestamp("aberto_em", { withTimezone: true }).notNull().defaultNow(),
  valorInicial: integer("valor_inicial").notNull(),
  fechadoPor: uuid("fechado_por"),
  fechadoEm: timestamp("fechado_em", { withTimezone: true }),
  valorEsperado: integer("valor_esperado"),
  valorContado: integer("valor_contado"),
  diferenca: integer("diferenca"),
});

// Tudo que muda o dinheiro físico do turno. Entradas positivas, saídas negativas.
export const caixaMovimentos = pgTable("caixa_movimentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  turnoId: uuid("turno_id")
    .notNull()
    .references(() => caixaTurnos.id),
  tipo: text("tipo", { enum: ["pagamento", "estorno", "despesa", "sangria", "reforco"] }).notNull(),
  valor: integer("valor").notNull(),
  motivo: text("motivo"),
  autorId: uuid("autor_id").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

// Categorias de despesa, como energia, limpeza e manutenção.
export const despesaCategorias = pgTable("despesa_categorias", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull().unique(),
});

// Despesas do hotel. A paga em dinheiro do caixa fica ligada ao turno.
export const despesas = pgTable("despesas", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoriaId: uuid("categoria_id")
    .notNull()
    .references(() => despesaCategorias.id),
  descricao: text("descricao").notNull(),
  valor: integer("valor").notNull(),
  data: date("data").notNull(),
  situacao: text("situacao", { enum: ["a_pagar", "paga"] }).notNull(),
  forma: text("forma"),
  doCaixa: boolean("do_caixa").notNull().default(false),
  turnoId: uuid("turno_id").references(() => caixaTurnos.id),
  pagaEm: timestamp("paga_em", { withTimezone: true }),
  autorId: uuid("autor_id").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});
