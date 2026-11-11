// O que é: aplica no banco as migrations da pasta src/lib/db/migrations.
// Onde é usado: migrar-cli.ts, testes/apoio/global-setup.ts e testes/navegador/preparar.ts.

import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const PASTA = path.join(process.cwd(), "src/lib/db/migrations");

// Aplica as migrations pendentes no banco da URL informada.
export async function aplicarMigracoes(url: string, pasta = PASTA) {
  if (!existsSync(path.join(pasta, "meta/_journal.json"))) return;
  const cliente = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(cliente), { migrationsFolder: pasta });
  } finally {
    await cliente.end();
  }
}
