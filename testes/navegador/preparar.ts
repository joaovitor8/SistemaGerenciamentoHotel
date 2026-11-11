// O que é: preparação dos testes no navegador.
// Onde é usado: testes/playwright.config.ts.

import { aplicarMigracoes } from "../../src/lib/db/migrar";
import { limparBanco } from "../apoio/db";

// Atualiza e limpa o banco de teste.
export default async function preparar() {
  await aplicarMigracoes(process.env.DATABASE_URL_TESTE!);
  await limparBanco();
}
