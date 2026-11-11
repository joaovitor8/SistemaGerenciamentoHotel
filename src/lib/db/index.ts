// O que é: conexão com o PostgreSQL e os tipos usados para falar com o banco.
// Onde é usado: nos serviços de acesso e hotel, na rota /api/saude e nos testes.

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const url =
  process.env.NODE_ENV === "test"
    ? process.env.DATABASE_URL_TESTE
    : process.env.DATABASE_URL;

// O recarregamento do `next dev` reavalia este módulo; reaproveita a conexão.
const global_ = globalThis as unknown as { clientePostgres?: postgres.Sql };
const cliente = global_.clientePostgres ?? postgres(url!, { onnotice: () => {} });
if (process.env.NODE_ENV !== "production") global_.clientePostgres = cliente;

export const db = drizzle(cliente);

// Tipo da conexão principal.
export type Database = typeof db;
// Tipo da conexão dentro de uma transação.
export type Transacao = Parameters<Parameters<Database["transaction"]>[0]>[0];
// Aceita os dois: permite que um serviço rode dentro ou fora de transação.
export type Db = Database | Transacao;
