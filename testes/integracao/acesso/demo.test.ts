// O que é: testes do modo demonstração (DEMO=1): entrada sem senha só nas contas de demonstração.
// Onde é usado: "npm run test:int".

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ErroPermissao } from "@/lib/erros";
import { atorDaSessao, autenticar, entrarDemonstracao, trocarSenha } from "@/modules/acesso/service";
import { limparBanco } from "@testes/apoio/db";
import { novoUsuario } from "@testes/apoio/fabricas";

beforeEach(async () => {
  await limparBanco();
  process.env.DEMO = "1";
});
afterEach(() => {
  delete process.env.DEMO;
});

describe("entrarDemonstracao", () => {
  it("abre a sessão de uma conta de demonstração sem senha", async () => {
    const u = await novoUsuario("Gerente", "gerente@demo.local");
    const token = await entrarDemonstracao("gerente@demo.local");
    expect((await atorDaSessao(token))?.usuarioId).toBe(u.id);
  });

  it("só funciona com DEMO=1", async () => {
    await novoUsuario("Gerente", "gerente@demo.local");
    delete process.env.DEMO;
    await expect(entrarDemonstracao("gerente@demo.local")).rejects.toBeInstanceOf(ErroPermissao);
  });

  it("recusa qualquer e-mail fora da lista de demonstração, inclusive o administrador", async () => {
    await novoUsuario("Administrador", "admin@demo.local");
    await expect(entrarDemonstracao("admin@demo.local")).rejects.toMatchObject({ codigo: "CONTA_DEMO_INVALIDA" });
  });

  it("avisa quando os dados de demonstração ainda não foram criados", async () => {
    await expect(entrarDemonstracao("recepcao@demo.local")).rejects.toMatchObject({ codigo: "DEMO_SEM_DADOS" });
  });
});

describe("permissões das contas de demonstração", () => {
  it("o Gerente de demonstração não faz o que estragaria a vitrine para os outros visitantes", async () => {
    await novoUsuario("Gerente", "gerente@demo.local");
    const demo = await atorDaSessao(await entrarDemonstracao("gerente@demo.local"));
    for (const p of ["hospedes.anonimizar", "quartos.configurar", "tarifas.configurar", "caixa.fechar_qualquer"] as const)
      expect(demo?.permissoes.has(p)).toBe(false);
    expect(demo?.permissoes.has("reservas.criar")).toBe(true);
  });

  it("um Gerente comum mantém todas as permissões", async () => {
    const u = await novoUsuario("Gerente");
    const { token } = await autenticar(u.email, u.senha);
    expect((await atorDaSessao(token))?.permissoes.has("hospedes.anonimizar")).toBe(true);
  });
});

describe("troca de senha no modo demonstração", () => {
  it("conta de demonstração não troca a senha; as outras trocam", async () => {
    const demo = await novoUsuario("Recepção", "recepcao@demo.local");
    const ator = { usuarioId: demo.id, nome: "Demo", permissoes: new Set<never>() };
    await expect(trocarSenha(ator, demo.senha, "outra-senha-longa")).rejects.toMatchObject({ codigo: "DEMO_SENHA_FIXA" });
    const comum = await novoUsuario("Recepção");
    await expect(
      trocarSenha({ ...ator, usuarioId: comum.id }, comum.senha, "outra-senha-longa"),
    ).resolves.toBeUndefined();
  });
});
