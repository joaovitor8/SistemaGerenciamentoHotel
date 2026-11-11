// O que é: testes dos links do hóspede e da geração de QR Code.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroPermissao } from "@/lib/erros";
import { garantirLink, qrSvg, resolverLink, revogarLink, urlHospede } from "@/modules/qrcode/service";
import { cancelarReserva } from "@/modules/reservas/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaReserva } from "@testes/apoio/fabricas";

beforeEach(limparBanco);

describe("links do hóspede", () => {
  it("cria um token longo, devolve o mesmo nas próximas vezes e resolve a reserva", async () => {
    const r = await novaReserva();
    const { token } = await garantirLink(db, r.id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await garantirLink(db, r.id)).token).toBe(token);
    expect((await resolverLink(token))?.reservaId).toBe(r.id);
    expect(await resolverLink("invalido")).toBeNull();
    expect(urlHospede(token)).toMatch(new RegExp(`/r/${token}$`));
  });

  it("chamadas simultâneas criam um só link", async () => {
    const r = await novaReserva();
    const tokens = await Promise.all([1, 2, 3].map(() => garantirLink(db, r.id)));
    expect(new Set(tokens.map((t) => t.token)).size).toBe(1);
  });

  it("revogar invalida o link, gera outro na próxima vez e fica na auditoria", async () => {
    const r = await novaReserva();
    const { token } = await garantirLink(db, r.id);
    await expect(revogarLink(atorCom(), r.id)).rejects.toBeInstanceOf(ErroPermissao);
    await revogarLink(atorCom("links.revogar"), r.id);
    expect(await resolverLink(token)).toBeNull();
    expect((await garantirLink(db, r.id)).token).not.toBe(token);
    expect(await ultimaAuditoria()).toMatchObject({ acao: "link.revogado", entidadeId: r.id });
  });

  it("expira 30 dias depois do encerramento da reserva", async () => {
    const r = await novaReserva();
    const { token } = await garantirLink(db, r.id);
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: r.id, motivo: "x" });
    expect(await resolverLink(token)).not.toBeNull();
    expect(await resolverLink(token, new Date(Date.now() + 31 * 86_400_000))).toBeNull();
  });

  it("gera o QR Code em SVG", async () => {
    expect(await qrSvg("https://exemplo.test/r/abc")).toContain("<svg");
  });
});
