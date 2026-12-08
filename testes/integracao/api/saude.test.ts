// O que é: testes de /api/saude.
// Onde é usado: "npm run test:int".

import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { GET } from "@/app/api/saude/route";

describe("GET /api/saude", () => {
  it("responde 200 quando o banco responde", async () => {
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
  });

  it("responde 503 quando o banco não responde", async () => {
    const espiao = vi.spyOn(db, "verificar").mockRejectedValueOnce(new Error("pasta sem acesso"));
    const r = await GET();
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ ok: false });
    espiao.mockRestore();
  });
});
