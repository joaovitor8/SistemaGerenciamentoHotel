// O que é: configuração dos testes unitários e de integração.
// Onde é usado: "npm run test:unit" e "npm run test:int".

import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { PASTA_DADOS_TESTE } from "./apoio/pastas";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const alias = {
  "@testes": fileURLToPath(new URL(".", import.meta.url)),
  "@": fileURLToPath(new URL("../src", import.meta.url)),
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          root: raiz,
          include: ["testes/unitarios/**/*.test.{ts,tsx}"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "int",
          root: raiz,
          include: ["testes/integracao/**/*.test.{ts,tsx}"],
          globalSetup: ["./testes/apoio/global-setup.ts"],
          env: { DADOS_DIR: PASTA_DADOS_TESTE },
          fileParallelism: false,
          maxWorkers: 1,
          testTimeout: 20000,
        },
      },
    ],
  },
});
