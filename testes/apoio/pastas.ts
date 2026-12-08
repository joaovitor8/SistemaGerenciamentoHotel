// O que é: as pastas de dados usadas pelos testes (nunca a pasta dados/ de desenvolvimento).
// Onde é usado: testes/vitest.config.mts, testes/apoio/global-setup.ts e testes/playwright.config.ts.

import { tmpdir } from "node:os";
import path from "node:path";

export const PASTA_DADOS_TESTE = path.join(tmpdir(), "hotel-dados-teste");
export const PASTA_DADOS_E2E = path.join(tmpdir(), "hotel-dados-e2e");
