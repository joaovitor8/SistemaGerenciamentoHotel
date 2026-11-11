// O que é: testes da administração de usuários e perfis.
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novoUsuario } from "@testes/apoio/fabricas";
import { PERFIS_INICIAIS, PERMISSOES } from "@/modules/acesso/permissoes";
import { perfis, usuarios } from "@/modules/acesso/schema";
import {
  atualizarUsuario,
  criarUsuario,
  desativarUsuario,
  excluirPerfil,
  gerarSenhaTemporaria,
  listarAuditoria,
  listarPerfis,
  listarUsuarios,
  reativarUsuario,
  salvarPerfil,
} from "@/modules/acesso/gestao";
import { atorDaSessao, autenticar, garantirPerfisIniciais } from "@/modules/acesso/service";

const adm = atorCom(...PERMISSOES);
// Pode gerenciar, mas tem bem menos acesso que um administrador.
const limitado = atorCom("usuarios.gerenciar", "perfis.gerenciar", "quartos.ver");

// Busca o id de um perfil pelo nome.
async function idDoPerfil(nome: string): Promise<string> {
  await garantirPerfisIniciais();
  const [p] = await db.select().from(perfis).where(eq(perfis.nome, nome));
  return p.id;
}

beforeEach(limparBanco);

describe("permissões", () => {
  it("exige a permissão em toda operação", async () => {
    const sem = atorCom();
    const id = "00000000-0000-0000-0000-000000000000";
    const chamadas = [
      () => criarUsuario(sem, { nome: "X", email: "x@x.com", perfilId: id }),
      () => atualizarUsuario(sem, { id, nome: "X" }),
      () => desativarUsuario(sem, id),
      () => reativarUsuario(sem, id),
      () => gerarSenhaTemporaria(sem, id),
      () => listarUsuarios(sem),
      () => listarPerfis(sem),
      () => salvarPerfil(sem, { nome: "X", permissoes: [] }),
      () => excluirPerfil(sem, id),
      () => listarAuditoria(sem, { pagina: 1 }),
    ];
    for (const c of chamadas) await expect(c()).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("usuários", () => {
  it("cria com senha temporária que força a troca", async () => {
    const perfilId = await idDoPerfil("Recepção");
    const { id, senhaTemporaria } = await criarUsuario(adm, {
      nome: "Ana",
      email: " ANA@x.com ",
      perfilId,
    });
    const r = await autenticar("ana@x.com", senhaTemporaria);
    expect(r.trocarSenha).toBe(true);
    expect(await ultimaAuditoriaDo(id)).toMatchObject({ acao: "usuario.criado" });
    await expect(
      criarUsuario(adm, { nome: "Ana 2", email: "ana@x.com", perfilId }),
    ).rejects.toMatchObject({ codigo: "EMAIL_DUPLICADO" });
    await expect(criarUsuario(adm, { nome: "", email: "invalido", perfilId })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
  });

  it("protege o último administrador ativo", async () => {
    const unico = await novoUsuario("Administrador");
    const recepcaoId = await idDoPerfil("Recepção");
    await expect(desativarUsuario(adm, unico.id)).rejects.toMatchObject({ codigo: "ULTIMO_ADMIN" });
    await expect(
      atualizarUsuario(adm, { id: unico.id, perfilId: recepcaoId }),
    ).rejects.toMatchObject({ codigo: "ULTIMO_ADMIN" });
  });

  it("permite remover um administrador quando resta outro", async () => {
    const a = await novoUsuario("Administrador");
    await novoUsuario("Administrador");
    await desativarUsuario(adm, a.id);
    const [u] = await db.select().from(usuarios).where(eq(usuarios.id, a.id));
    expect(u.ativo).toBe(false);
  });

  it("não deixa dois administradores se removerem ao mesmo tempo", async () => {
    const admins = await Promise.all(Array.from({ length: 8 }, () => novoUsuario("Administrador")));
    const r = await Promise.allSettled(admins.map((a) => desativarUsuario(adm, a.id)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(7);
  });

  it("desativar encerra a sessão e impede novo login", async () => {
    const outro = await novoUsuario();
    const { token } = await autenticar(outro.email, outro.senha);
    await desativarUsuario(adm, outro.id);
    expect(await atorDaSessao(token)).toBeNull();
    await expect(autenticar(outro.email, outro.senha)).rejects.toMatchObject({
      codigo: "LOGIN_INVALIDO",
    });
    await reativarUsuario(adm, outro.id);
    await expect(autenticar(outro.email, outro.senha)).resolves.toBeDefined();
  });

  it("senha temporária força a troca e encerra as sessões", async () => {
    const outro = await novoUsuario();
    const { token } = await autenticar(outro.email, outro.senha);
    const senha = await gerarSenhaTemporaria(adm, outro.id);
    expect(await atorDaSessao(token)).toBeNull();
    expect((await autenticar(outro.email, senha)).trocarSenha).toBe(true);
    expect(await ultimaAuditoriaDo(outro.id)).toMatchObject({
      acao: "usuario.senha_temporaria",
      entidadeId: outro.id,
    });
  });

  it("nunca grava o hash da senha na auditoria", async () => {
    const perfilId = await idDoPerfil("Recepção");
    const { id } = await criarUsuario(adm, { nome: "Ana", email: "ana@x.com", perfilId });
    await atualizarUsuario(adm, { id, nome: "Ana Maria" });
    const registro = await ultimaAuditoria();
    expect(registro).toMatchObject({ acao: "usuario.atualizado" });
    expect(JSON.stringify(registro)).not.toContain("argon2");
  });

  it("lista com o nome do perfil, sem o hash", async () => {
    await novoUsuario("Governança");
    const [u] = await listarUsuarios(adm);
    expect(u.perfil).toBe("Governança");
    expect(u).not.toHaveProperty("senhaHash");
  });
});

describe("perfis", () => {
  it("mudança de perfil vale na requisição seguinte", async () => {
    const fulano = await novoUsuario("Recepção");
    const { token } = await autenticar(fulano.email, fulano.senha);
    expect((await atorDaSessao(token))?.permissoes.has("reservas.criar")).toBe(true);
    const id = await idDoPerfil("Recepção");
    await salvarPerfil(adm, { id, nome: "Recepção", permissoes: ["quartos.ver"] });
    expect((await atorDaSessao(token))?.permissoes.has("reservas.criar")).toBe(false);
    expect(await ultimaAuditoria()).toMatchObject({ acao: "perfil.salvo", entidadeId: id });
  });

  it("administrador não é editável nem excluível", async () => {
    const id = await idDoPerfil("Administrador");
    await expect(salvarPerfil(adm, { id, nome: "X", permissoes: [] })).rejects.toMatchObject({
      codigo: "PERFIL_SISTEMA",
    });
    await expect(excluirPerfil(adm, id)).rejects.toMatchObject({ codigo: "PERFIL_SISTEMA" });
  });

  it("perfil em uso não é excluído; livre é", async () => {
    const emUso = await idDoPerfil("Recepção");
    await novoUsuario("Recepção");
    await expect(excluirPerfil(adm, emUso)).rejects.toMatchObject({ codigo: "PERFIL_EM_USO" });
    const { id } = await salvarPerfil(adm, { nome: "Temporário", permissoes: ["quartos.ver"] });
    await excluirPerfil(adm, id);
    expect((await listarPerfis(adm)).map((p) => p.nome)).not.toContain("Temporário");
  });

  it("recusa nome repetido e permissão fora do catálogo", async () => {
    await garantirPerfisIniciais();
    await expect(salvarPerfil(adm, { nome: "Gerente", permissoes: [] })).rejects.toMatchObject({
      codigo: "PERFIL_DUPLICADO",
    });
    await expect(
      salvarPerfil(adm, { nome: "Novo", permissoes: ["inventada" as never] }),
    ).rejects.toBeInstanceOf(ErroValidacao);
  });
});

describe("acesso superior", () => {
  it("não atribui perfil com mais acesso que o próprio", async () => {
    const admin = await idDoPerfil("Administrador");
    const alvo = await novoUsuario("Governança");
    await expect(
      criarUsuario(limitado, { nome: "X", email: "x@x.com", perfilId: admin }),
    ).rejects.toMatchObject({ codigo: "ACESSO_SUPERIOR" });
    await expect(atualizarUsuario(limitado, { id: alvo.id, perfilId: admin })).rejects.toMatchObject({
      codigo: "ACESSO_SUPERIOR",
    });
  });

  it("não mexe em quem tem mais acesso que o próprio", async () => {
    const chefe = await novoUsuario("Administrador");
    await novoUsuario("Administrador");
    const governanca = await idDoPerfil("Governança");
    for (const chamada of [
      () => gerarSenhaTemporaria(limitado, chefe.id),
      () => desativarUsuario(limitado, chefe.id),
      () => reativarUsuario(limitado, chefe.id),
      () => atualizarUsuario(limitado, { id: chefe.id, nome: "X" }),
      () => atualizarUsuario(limitado, { id: chefe.id, perfilId: governanca }),
    ])
      await expect(chamada()).rejects.toMatchObject({ codigo: "ACESSO_SUPERIOR" });
  });

  it("não concede em perfil o que não possui", async () => {
    await expect(
      salvarPerfil(limitado, { nome: "Novo", permissoes: ["pagamentos.estornar"] }),
    ).rejects.toMatchObject({ codigo: "ACESSO_SUPERIOR" });
    const recepcao = await idDoPerfil("Recepção");
    await expect(
      salvarPerfil(limitado, { id: recepcao, nome: "Recepção", permissoes: [] }),
    ).rejects.toMatchObject({ codigo: "ACESSO_SUPERIOR" });
    await expect(excluirPerfil(limitado, recepcao)).rejects.toMatchObject({
      codigo: "ACESSO_SUPERIOR",
    });
    await expect(salvarPerfil(limitado, { nome: "Menor", permissoes: ["quartos.ver"] })).resolves.toBeDefined();
  });

  it("permite gerenciar quem tem acesso igual ou menor", async () => {
    const governanca = await idDoPerfil("Governança");
    const gerente = atorCom(...PERFIS_INICIAIS["Governança"].permissoes, "usuarios.gerenciar");
    const alvo = await novoUsuario("Governança");
    await expect(gerarSenhaTemporaria(gerente, alvo.id)).resolves.toBeDefined();
    await expect(
      criarUsuario(gerente, { nome: "Y", email: "y@x.com", perfilId: governanca }),
    ).resolves.toBeDefined();
  });
});

describe("auditoria", () => {
  it("guarda as permissões antes e depois da edição do perfil", async () => {
    const { id } = await salvarPerfil(adm, { nome: "Teste", permissoes: ["quartos.ver"] });
    await salvarPerfil(adm, { id, nome: "Teste 2", permissoes: ["reservas.ver"] });
    expect(await ultimaAuditoria()).toMatchObject({
      acao: "perfil.salvo",
      antes: { nome: "Teste", permissoes: ["quartos.ver"] },
      depois: { nome: "Teste 2", permissoes: ["reservas.ver"] },
    });
  });

  it("registra o perfil do usuário pelo nome, não pelo id", async () => {
    const alvo = await novoUsuario("Governança");
    await atualizarUsuario(adm, { id: alvo.id, perfilId: await idDoPerfil("Recepção") });
    expect(await ultimaAuditoria()).toMatchObject({
      antes: { perfil: "Governança" },
      depois: { perfil: "Recepção" },
    });
  });

  it("mostra quem foi afetado pela ação", async () => {
    const alvo = await novoUsuario("Governança");
    await desativarUsuario(adm, alvo.id);
    const { id } = await salvarPerfil(adm, { nome: "Alvo do perfil", permissoes: [] });
    const { itens } = await listarAuditoria(adm, { pagina: 1 });
    expect(itens.find((i) => i.entidadeId === alvo.id)?.alvo).toBe("Usuário Governança");
    expect(itens.find((i) => i.entidadeId === id)?.alvo).toBe("Alvo do perfil");
  });

  it("filtra por entidade e pagina", async () => {
    const perfilId = await idDoPerfil("Recepção");
    await criarUsuario(adm, { nome: "A", email: "a@x.com", perfilId });
    await salvarPerfil(adm, { nome: "Novo", permissoes: [] });
    const r = await listarAuditoria(adm, { entidade: "perfil", pagina: 1 });
    expect(r.total).toBe(1);
    expect(r.itens[0].acao).toBe("perfil.salvo");
    expect((await listarAuditoria(adm, { pagina: 2 })).itens).toHaveLength(0);
  });
});

// Busca o registro de auditoria de um item.
async function ultimaAuditoriaDo(entidadeId: string) {
  const r = await listarAuditoria(adm, { pagina: 1 });
  return r.itens.find((i) => i.entidadeId === entidadeId);
}
