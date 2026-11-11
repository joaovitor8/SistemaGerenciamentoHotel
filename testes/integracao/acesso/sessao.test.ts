// O que é: testes de login, bloqueio, sessão e troca de senha.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { ErroNegocio, ErroValidacao } from "@/lib/erros";
import { limparBanco } from "@testes/apoio/db";
import { novoUsuario } from "@testes/apoio/fabricas";
import { atorDaSessao, autenticar, encerrarSessao, trocarSenha } from "@/modules/acesso/service";

beforeEach(limparBanco);

describe("autenticar", () => {
  it("aceita e-mail com maiúsculas e espaços", async () => {
    const u = await novoUsuario();
    const { token, trocarSenha: trocar } = await autenticar(`  ${u.email.toUpperCase()} `, u.senha);
    expect(trocar).toBe(false);
    expect((await atorDaSessao(token))?.usuarioId).toBe(u.id);
  });

  it("dá a mesma resposta para senha errada e conta inexistente", async () => {
    const u = await novoUsuario();
    const e1 = await autenticar(u.email, "errada").catch((e) => e);
    const e2 = await autenticar("naoexiste@x.com", "errada").catch((e) => e);
    expect(e1).toBeInstanceOf(ErroNegocio);
    expect(e1.message).toBe(e2.message);
    expect(e1.codigo).toBe(e2.codigo);
  });

  it("bloqueia 15 minutos após 5 erros, inclusive a senha certa", async () => {
    const u = await novoUsuario();
    const t0 = new Date("2026-11-04T12:00:00Z");
    for (let i = 0; i < 5; i++) await autenticar(u.email, "errada", t0).catch(() => {});
    await expect(autenticar(u.email, u.senha, t0)).rejects.toMatchObject({
      codigo: "LOGIN_BLOQUEADO",
    });
    await expect(
      autenticar(u.email, u.senha, new Date(t0.getTime() + 15 * 60_000 + 1)),
    ).resolves.toBeDefined();
  });

  it("tentativas simultâneas não apagam o bloqueio", async () => {
    const u = await novoUsuario();
    await Promise.allSettled(Array.from({ length: 23 }, () => autenticar(u.email, "errada")));
    await expect(autenticar(u.email, u.senha)).rejects.toMatchObject({
      codigo: "LOGIN_BLOQUEADO",
    });
  });

  it("conta bloqueada dá a mesma mensagem de conta inexistente", async () => {
    const u = await novoUsuario();
    for (let i = 0; i < 5; i++) await autenticar(u.email, "errada").catch(() => {});
    const bloqueada = await autenticar(u.email, "errada").catch((e) => e);
    const inexistente = await autenticar("naoexiste@x.com", "errada").catch((e) => e);
    expect(bloqueada.codigo).toBe("LOGIN_BLOQUEADO");
    expect(bloqueada.message).toBe(inexistente.message);
  });

  it("quatro erros seguidos de acerto zeram a contagem", async () => {
    const u = await novoUsuario();
    for (let i = 0; i < 4; i++) await autenticar(u.email, "errada").catch(() => {});
    await autenticar(u.email, u.senha);
    for (let i = 0; i < 4; i++) await autenticar(u.email, "errada").catch(() => {});
    await expect(autenticar(u.email, u.senha)).resolves.toBeDefined();
  });
});

describe("sessão", () => {
  it("expira após 12 horas sem uso", async () => {
    const u = await novoUsuario();
    const { token } = await autenticar(u.email, u.senha);
    const quaseDozeHoras = new Date(Date.now() + 11 * 3600_000);
    expect(await atorDaSessao(token, quaseDozeHoras)).not.toBeNull();
    expect(await atorDaSessao(token, new Date(quaseDozeHoras.getTime() + 11 * 3600_000))).not.toBeNull();
    expect(
      await atorDaSessao(token, new Date(quaseDozeHoras.getTime() + 23 * 3600_000 + 1000)),
    ).toBeNull();
  });

  it("recusa token desconhecido e sessão encerrada", async () => {
    const u = await novoUsuario();
    const { token } = await autenticar(u.email, u.senha);
    expect(await atorDaSessao("inexistente")).toBeNull();
    await encerrarSessao(token);
    expect(await atorDaSessao(token)).toBeNull();
  });

  it("carrega as permissões do perfil", async () => {
    const r = await novoUsuario("Recepção");
    const a = await novoUsuario("Administrador");
    const atorR = await atorDaSessao((await autenticar(r.email, r.senha)).token);
    const atorA = await atorDaSessao((await autenticar(a.email, a.senha)).token);
    expect(atorR?.permissoes.has("reservas.criar")).toBe(true);
    expect(atorR?.permissoes.has("usuarios.gerenciar")).toBe(false);
    expect(atorA?.permissoes.has("usuarios.gerenciar")).toBe(true);
    expect(atorA?.permissoes.has("relatorios.financeiros")).toBe(true);
  });
});

describe("trocarSenha", () => {
  it("recusa senha curta, senha igual e senha atual errada", async () => {
    const u = await novoUsuario();
    const ator = (await atorDaSessao((await autenticar(u.email, u.senha)).token))!;
    await expect(trocarSenha(ator, u.senha, "curta")).rejects.toBeInstanceOf(ErroValidacao);
    await expect(trocarSenha(ator, u.senha, u.senha)).rejects.toBeInstanceOf(ErroValidacao);
    await expect(trocarSenha(ator, "errada", "novasenhasegura")).rejects.toMatchObject({
      codigo: "SENHA_ATUAL_INCORRETA",
    });
  });

  it("encerra as sessões e passa a valer a nova senha", async () => {
    const u = await novoUsuario();
    const { token } = await autenticar(u.email, u.senha);
    const ator = (await atorDaSessao(token))!;
    await trocarSenha(ator, u.senha, "novasenhasegura");
    expect(await atorDaSessao(token)).toBeNull();
    await expect(autenticar(u.email, u.senha)).rejects.toBeInstanceOf(ErroNegocio);
    await expect(autenticar(u.email, "novasenhasegura")).resolves.toBeDefined();
  });
});
