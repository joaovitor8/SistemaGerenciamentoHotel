// O que é: consultas rápidas ao banco, só para testes.
// Onde é usado: testes de integração.

import { count, desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditoria, perfis, usuarios } from "@/modules/acesso/schema";
import { reservas } from "@/modules/reservas/schema";

// Conta os perfis gravados.
export async function contarPerfis(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(perfis);
  return r.n;
}

// Conta os usuários gravados.
export async function contarUsuarios(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(usuarios);
  return r.n;
}

// Busca o registro de auditoria mais recente.
export async function ultimaAuditoria() {
  const [r] = await db.select().from(auditoria).orderBy(desc(auditoria.criadoEm)).limit(1);
  return r;
}

// Conta as reservas gravadas.
export async function contarReservas(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(reservas);
  return r.n;
}
