import { count, desc } from "drizzle-orm";
import { db } from "@/db";
import { auditoria, perfis, usuarios } from "@/modules/acesso/schema";

export async function contarPerfis(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(perfis);
  return r.n;
}

export async function contarUsuarios(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(usuarios);
  return r.n;
}

export async function ultimaAuditoria() {
  const [r] = await db.select().from(auditoria).orderBy(desc(auditoria.criadoEm)).limit(1);
  return r;
}
