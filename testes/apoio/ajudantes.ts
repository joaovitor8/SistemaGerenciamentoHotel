// O que é: consultas rápidas ao banco, só para testes.
// Onde é usado: testes de integração.

import { db } from "@/lib/db";
import { auditoria, perfis, usuarios } from "@/modules/acesso/schema";
import { reservas } from "@/modules/reservas/schema";

// Conta os perfis gravados.
export async function contarPerfis(): Promise<number> {
  return (await db.colecao(perfis).listar()).length;
}

// Conta os usuários gravados.
export async function contarUsuarios(): Promise<number> {
  return (await db.colecao(usuarios).listar()).length;
}

// Busca o registro de auditoria mais recente.
export async function ultimaAuditoria() {
  const lista = await db.colecao(auditoria).listar();
  return lista.reduce((a, b) => (b.criadoEm >= a.criadoEm ? b : a), lista[0]);
}

// Conta as reservas gravadas.
export async function contarReservas(): Promise<number> {
  return (await db.colecao(reservas).listar()).length;
}
