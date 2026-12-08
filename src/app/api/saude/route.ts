// O que é: endereço GET /api/saude, que informa se o sistema e a pasta de dados estão funcionando.
// Onde é usado: verificação manual, como depois de um deploy.

import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Responde 200 se dá para gravar e ler na pasta de dados, e 503 se não dá.
export async function GET() {
  try {
    await db.verificar();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
