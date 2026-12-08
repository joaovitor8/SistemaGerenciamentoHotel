// O que é: configuração dos testes no navegador.
// Onde é usado: "npm run test:e2e".

import "dotenv/config";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { PASTA_DADOS_E2E } from "./apoio/pastas";

// Os testes criam dados direto na pasta de dados de teste, a mesma usada pelo servidor.
process.env.DADOS_DIR = PASTA_DADOS_E2E;

const PORTA = 3100;

export default defineConfig({
  testDir: "./navegador",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "line",
  timeout: 60_000,
  globalSetup: "./navegador/preparar.ts",
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], locale: "pt-BR" } }],
  webServer: {
    command: `npx next dev --port ${PORTA}`,
    cwd: path.join(__dirname, ".."),
    url: `http://localhost:${PORTA}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    // DEMO=1: os testes também cobrem o modo demonstração (só afeta as contas @demo.local).
    env: { DADOS_DIR: PASTA_DADOS_E2E, DEMO: "1" },
  },
});
