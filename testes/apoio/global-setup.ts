// O que é: preparação dos testes de integração.
// Onde é usado: testes/vitest.config.mts.

import { aplicarMigracoes } from "../../src/lib/db/migrar";

// Atualiza o banco de teste antes de rodar os testes.
export default async function setup() {
  await aplicarMigracoes(process.env.DATABASE_URL_TESTE!);
}
