// O que é: as tabelas da conta da reserva: lançamentos, pagamentos e parcelas.
// Onde é usado: cobranca/service.ts, cobranca/pagamentos.ts e "npm run db:gerar".

import { type AnyPgColumn, date, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { caixaTurnos } from "@/modules/caixa/schema";
import { reservas } from "@/modules/reservas/schema";

// Extras (frigobar, multa) e descontos lançados à mão na conta.
export const contaLancamentos = pgTable("conta_lancamentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  reservaId: uuid("reserva_id")
    .notNull()
    .references(() => reservas.id),
  tipo: text("tipo", { enum: ["extra", "desconto"] }).notNull(),
  descricao: text("descricao").notNull(),
  valor: integer("valor").notNull(),
  autorId: uuid("autor_id").notNull(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

// Pagamentos recebidos. Nunca são editados: o estorno é outra linha, com valor negativo.
export const pagamentos = pgTable(
  "pagamentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservaId: uuid("reserva_id")
      .notNull()
      .references(() => reservas.id),
    forma: text("forma", { enum: ["dinheiro", "pix", "cartao_debito", "cartao_credito"] }).notNull(),
    valor: integer("valor").notNull(),
    autorizacao: text("autorizacao"),
    parcelas: integer("parcelas"),
    taxaBp: integer("taxa_bp"),
    turnoId: uuid("turno_id").references(() => caixaTurnos.id),
    estornoDeId: uuid("estorno_de_id").references((): AnyPgColumn => pagamentos.id),
    motivo: text("motivo"),
    chaveIdempotencia: text("chave_idempotencia").notNull(),
    autorId: uuid("autor_id").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("pagamentos_chave_unica").on(t.reservaId, t.chaveIdempotencia)],
);

// O que a operadora do cartão vai repassar ao hotel, parcela por parcela.
export const parcelas = pgTable("parcelas", {
  id: uuid("id").primaryKey().defaultRandom(),
  pagamentoId: uuid("pagamento_id")
    .notNull()
    .references(() => pagamentos.id),
  numero: integer("numero").notNull(),
  bruto: integer("bruto").notNull(),
  liquido: integer("liquido").notNull(),
  prevista: date("prevista").notNull(),
  situacao: text("situacao", { enum: ["pendente", "recebida", "cancelada"] }).notNull().default("pendente"),
  recebidaEm: date("recebida_em"),
});

// Contadores sequenciais, como o número dos comprovantes.
export const contadores = pgTable("contadores", {
  nome: text("nome").primaryKey(),
  valor: integer("valor").notNull(),
});

// Comprovantes emitidos. "dados" guarda o que foi impresso, para a segunda via sair igual.
export const comprovantes = pgTable("comprovantes", {
  id: uuid("id").primaryKey().defaultRandom(),
  numero: integer("numero").notNull().unique(),
  tipo: text("tipo", { enum: ["pagamento", "extrato_fechamento"] }).notNull(),
  reservaId: uuid("reserva_id")
    .notNull()
    .references(() => reservas.id),
  pagamentoId: uuid("pagamento_id").references(() => pagamentos.id),
  dados: jsonb("dados").notNull(),
  emitidoPor: uuid("emitido_por").notNull(),
  emitidoEm: timestamp("emitido_em", { withTimezone: true }).notNull().defaultNow(),
  impressoes: integer("impressoes").notNull().default(0),
});
