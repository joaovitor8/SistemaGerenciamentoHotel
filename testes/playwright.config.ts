// O que é: configuração dos testes no navegador.
// Onde é usado: "npm run test:e2e".

import "dotenv/config";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Os testes criam dados direto no banco de teste, o mesmo usado pelo servidor.
process.env.DATABASE_URL = process.env.DATABASE_URL_TESTE;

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
    env: { DATABASE_URL: process.env.DATABASE_URL_TESTE!, DEMO: "1" },
  },
});
