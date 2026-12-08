// O que é: limpeza do banco de teste.
// Onde é usado: testes de integração e testes/navegador/preparar.ts.

import { db } from "@/lib/db";

// Apaga os dados de todas as coleções.
export async function limparBanco(): Promise<void> {
  await db.esvaziar();
}
