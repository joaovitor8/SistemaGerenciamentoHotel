// O que é: teste que confirma a conexão com o banco.
// Onde é usado: "npm run test:int".

import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "@/lib/db";

it("conecta e executa uma consulta", async () => {
  const r = await db.execute(sql`select 1 as ok`);
  expect(r[0].ok).toBe(1);
});
