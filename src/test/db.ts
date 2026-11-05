import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function limparBanco(): Promise<void> {
  const tabelas = await db.execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  );
  if (tabelas.length === 0) return;
  const lista = tabelas.map((t) => `"${t.tablename}"`).join(", ");
  await db.execute(sql.raw(`TRUNCATE ${lista} CASCADE`));
}
