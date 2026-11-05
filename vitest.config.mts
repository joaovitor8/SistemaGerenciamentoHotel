// O que é: configuração dos testes unitários e de integração.
// Onde é usado: "npm run test:unit" e "npm run test:int".

import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/**/*.int.test.{ts,tsx}"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "int",
          include: ["src/**/*.int.test.{ts,tsx}"],
          globalSetup: ["./src/test/global-setup.ts"],
          fileParallelism: false,
          maxWorkers: 1,
          testTimeout: 20000,
        },
      },
    ],
  },
});
