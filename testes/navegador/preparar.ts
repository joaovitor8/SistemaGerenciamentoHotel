// O que é: preparação dos testes no navegador.
// Onde é usado: testes/playwright.config.ts.

import { limparBanco } from "../apoio/db";

// Limpa a pasta de dados de teste.
export default async function preparar() {
  await limparBanco();
}
