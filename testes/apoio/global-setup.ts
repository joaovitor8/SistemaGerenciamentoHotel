// O que é: preparação dos testes de integração.
// Onde é usado: testes/vitest.config.mts.

import { mkdir, rm } from "node:fs/promises";
import { PASTA_DADOS_TESTE } from "./pastas";

// Começa os testes com a pasta de dados de teste vazia.
export default async function setup() {
  await rm(PASTA_DADOS_TESTE, { recursive: true, force: true });
  await mkdir(PASTA_DADOS_TESTE, { recursive: true });
}
