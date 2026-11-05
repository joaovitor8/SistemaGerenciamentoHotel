// O que é: preparação dos testes no navegador.
// Onde é usado: playwright.config.ts.

import { aplicarMigracoes } from "../src/db/migrar";
import { limparBanco } from "../src/test/db";

// Atualiza e limpa o banco de teste.
export default async function preparar() {
  await aplicarMigracoes(process.env.DATABASE_URL_TESTE!);
  await limparBanco();
}
