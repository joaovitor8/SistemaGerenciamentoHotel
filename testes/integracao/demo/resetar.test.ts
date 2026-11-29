// O que é: testes da recriação diária dos dados da demonstração.
// Onde é usado: "npm run test:int".

import { count, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { semear } from "@/lib/db/dados-homologacao";
import { resetarDemo } from "@/lib/db/resetar-demo";
import { usuarios } from "@/modules/acesso/schema";
import { instalar } from "@/modules/acesso/service";
import { reservas } from "@/modules/reservas/schema";
import { limparBanco } from "@testes/apoio/db";
import { novaReserva } from "@testes/apoio/fabricas";

const contar = async () => (await db.select({ n: count() }).from(reservas))[0].n;

beforeEach(async () => {
  await limparBanco();
  await instalar({ nome: "Dono", email: "dono@exemplo.com", senha: "senha-do-dono-123" });
  process.env.DEMO = "1";
});
afterEach(() => {
  delete process.env.DEMO;
});

describe("resetarDemo", () => {
  it("apaga o que os visitantes criaram, semeia de novo e mantém o administrador", async () => {
    await semear();
    const original = await contar();
    await novaReserva();
    expect(await contar()).toBe(original + 1);

    await resetarDemo();

    expect(await contar()).toBe(original);
    expect(await db.select().from(usuarios).where(eq(usuarios.email, "dono@exemplo.com"))).toHaveLength(1);
    expect(await db.select().from(usuarios).where(eq(usuarios.email, "gerente@demo.local"))).toHaveLength(1);
  });

  it("nunca apaga um banco que não foi criado pelo seed, mesmo com DEMO=1", async () => {
    const real = await novaReserva();
    await expect(resetarDemo()).rejects.toThrow(/dados de demonstração/);
    expect(await db.select().from(reservas).where(eq(reservas.id, real.id))).toHaveLength(1);
  });

  it("recusa rodar sem DEMO=1", async () => {
    delete process.env.DEMO;
    await expect(resetarDemo()).rejects.toThrow(/DEMO=1/);
  });
});
