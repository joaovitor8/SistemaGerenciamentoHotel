// O que é: testes da instalação e da gravação na auditoria.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroValidacao } from "@/lib/erros";
import { contarPerfis, contarUsuarios, ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom } from "@testes/apoio/fabricas";
import { eq } from "drizzle-orm";
import { usuarios } from "@/modules/acesso/schema";
import { verificarSenha } from "@/modules/acesso/senha";
import { instalar, registrarAuditoria } from "@/modules/acesso/service";

beforeEach(limparBanco);

describe("instalar", () => {
  it("cria os perfis e o primeiro administrador", async () => {
    await instalar({ nome: "A", email: "A@X.com ", senha: "senhasegura1" });
    expect(await contarPerfis()).toBe(5);
    expect(await contarUsuarios()).toBe(1);
    const [u] = await db.select().from(usuarios).where(eq(usuarios.email, "a@x.com"));
    expect(await verificarSenha(u.senhaHash, "senhasegura1")).toBe(true);
  });

  it("repetir não duplica nem altera a senha", async () => {
    await instalar({ nome: "A", email: "a@x.com", senha: "senhasegura1" });
    await instalar({ nome: "A", email: "a@x.com", senha: "outrasenha123" });
    expect(await contarPerfis()).toBe(5);
    expect(await contarUsuarios()).toBe(1);
    const [u] = await db.select().from(usuarios);
    expect(await verificarSenha(u.senhaHash, "senhasegura1")).toBe(true);
  });

  it("recusa senha com menos de 10 caracteres", async () => {
    await expect(instalar({ nome: "A", email: "a@x.com", senha: "curta" })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
  });
});

describe("registrarAuditoria", () => {
  it("grava autor, ação e valores", async () => {
    const ator = atorCom();
    await registrarAuditoria(db, {
      ator,
      acao: "teste.acao",
      entidade: "teste",
      entidadeId: "1",
      antes: { a: 1 },
      depois: { a: 2 },
    });
    expect(await ultimaAuditoria()).toMatchObject({
      usuarioId: ator.usuarioId,
      acao: "teste.acao",
      entidadeId: "1",
      antes: { a: 1 },
      depois: { a: 2 },
    });
  });
});
