// O que é: teste que confirma que o db do sistema grava e lê coleções.
// Onde é usado: "npm run test:int".

import { beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hotel } from "@/modules/hotel/schema";
import { limparBanco } from "@testes/apoio/db";

beforeEach(limparBanco);

it("grava e lê uma coleção pelo db do sistema", async () => {
  await db.colecao(hotel).inserir({ id: 1 });
  const h = await db.colecao(hotel).buscar((h) => h.id === 1);
  expect(h?.horarioCheckin).toBe("14:00");
});
