// O que é: configuração dos testes no navegador.
// Onde é usado: "npm run test:e2e".

import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

// Os testes criam dados direto no banco de teste, o mesmo usado pelo servidor.
process.env.DATABASE_URL = process.env.DATABASE_URL_TESTE;

const PORTA = 3100;

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "line",
  timeout: 60_000,
  globalSetup: "./e2e/preparar.ts",
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], locale: "pt-BR" } }],
  webServer: {
    command: `npx next dev --port ${PORTA}`,
    url: `http://localhost:${PORTA}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: process.env.DATABASE_URL_TESTE! },
  },
});
