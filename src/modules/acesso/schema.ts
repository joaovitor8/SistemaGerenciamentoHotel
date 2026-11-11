// O que é: as tabelas de acesso no banco de dados.
// Onde é usado: acesso/service.ts, acesso/gestao.ts, testes/apoio e "npm run db:gerar".

import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Perfis de acesso, como Recepção e Gerente.
export const perfis = pgTable("perfis", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull().unique(),
  sistema: boolean("sistema").notNull().default(false),
  acessoTotal: boolean("acesso_total").notNull().default(false),
});

// Quais permissões cada perfil tem.
export const perfilPermissoes = pgTable(
  "perfil_permissoes",
  {
    perfilId: uuid("perfil_id")
      .notNull()
      .references(() => perfis.id, { onDelete: "cascade" }),
    permissao: text("permissao").notNull(),
  },
  (t) => [primaryKey({ columns: [t.perfilId, t.permissao] })],
);

// Pessoas que entram no sistema.
export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  senhaHash: text("senha_hash").notNull(),
  perfilId: uuid("perfil_id")
    .notNull()
    .references(() => perfis.id),
  ativo: boolean("ativo").notNull().default(true),
  trocarSenha: boolean("trocar_senha").notNull().default(false),
  tentativasFalhas: integer("tentativas_falhas").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

// Logins abertos. Guarda só o hash do token.
export const sessoes = pgTable("sessoes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  ultimoUso: timestamp("ultimo_uso", { withTimezone: true }).notNull().defaultNow(),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

// Histórico das ações sensíveis.
export const auditoria = pgTable("auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuarioId: uuid("usuario_id"),
  acao: text("acao").notNull(),
  entidade: text("entidade").notNull(),
  entidadeId: text("entidade_id").notNull(),
  antes: jsonb("antes"),
  depois: jsonb("depois"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});
