import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const PASTA = path.join(process.cwd(), "src/db/migrations");

export async function aplicarMigracoes(url: string, pasta = PASTA) {
  if (!existsSync(path.join(pasta, "meta/_journal.json"))) return;
  const cliente = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(cliente), { migrationsFolder: pasta });
  } finally {
    await cliente.end();
  }
}
