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

export type Database = typeof db;
export type Transacao = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Db = Database | Transacao;
