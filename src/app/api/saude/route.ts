// O que é: endereço GET /api/saude, que informa se o sistema e o banco estão funcionando.
// Onde é usado: verificação manual, como depois de um deploy.

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Responde 200 se o banco responder, e 503 se não responder.
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
