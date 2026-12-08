// O que é: administração de usuários, perfis e consulta da auditoria.
// Onde é usado: telas e ações em src/app/(painel)/admin/usuarios, perfis e auditoria.

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, ErroUnico, type Db, type Transacao } from "@/lib/db";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { PERMISSOES, type Permissao } from "./permissoes";
import { auditoria, perfilPermissoes, perfis, sessoes, usuarios } from "./schema";
import { gerarHashSenha } from "./senha";
import { exigirPermissao, permissoesDoPerfil, registrarAuditoria, type Ator } from "./service";

const PAGINA = 50;

const esquemaUsuario = z.object({
  nome: z.string().trim().min(1, "Informe o nome."),
  email: z.string().trim().toLowerCase().pipe(z.email("E-mail inválido.")),
  perfilId: z.uuid("Selecione um perfil."),
});

// Gera uma senha aleatória para o primeiro acesso.
function novaSenhaTemporaria(): string {
  return randomBytes(12).toString("base64url");
}

// Diz se o erro foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  return erro instanceof ErroUnico;
}

// Impede mexer em algo com mais permissões do que a pessoa tem.
function exigirAcessoSuficiente(ator: Ator, permissoes: Iterable<Permissao>): void {
  if ([...permissoes].some((p) => !ator.permissoes.has(p)))
    throw new ErroNegocio(
      "ACESSO_SUPERIOR",
      "Você só pode gerenciar pessoas e perfis com acesso igual ou menor que o seu.",
    );
}

// Busca o perfil e confere se a pessoa pode usá-lo. Devolve o perfil.
async function exigirPodeUsarPerfil(tx: Db, ator: Ator, perfilId: string) {
  const perfil = await tx.colecao(perfis).buscar(perfilId);
  if (!perfil) throw new ErroNaoEncontrado("Perfil");
  exigirAcessoSuficiente(ator, await permissoesDoPerfil(perfil.id, perfil.acessoTotal));
  return perfil;
}

// Busca o usuário e confere se a pessoa pode gerenciá-lo.
async function exigirPodeGerenciarUsuario(tx: Db, ator: Ator, usuarioId: string) {
  const alvo = await tx.colecao(usuarios).buscar(usuarioId);
  if (!alvo) throw new ErroNaoEncontrado("Usuário");
  const perfil = await exigirPodeUsarPerfil(tx, ator, alvo.perfilId);
  return { alvo, perfil };
}

// Impede que o sistema fique sem nenhum administrador ativo.
// As transações rodam uma por vez, então dois administradores não se removem ao mesmo tempo.
async function garantirOutroAdministrador(tx: Transacao, usuarioId: string): Promise<void> {
  const alvo = await tx.colecao(usuarios).buscar(usuarioId);
  if (!alvo) throw new ErroNaoEncontrado("Usuário");
  const totais = new Set((await tx.colecao(perfis).listar((p) => p.acessoTotal)).map((p) => p.id));
  if (!totais.has(alvo.perfilId) || !alvo.ativo) return;
  const n = (await tx.colecao(usuarios).listar((u) => totais.has(u.perfilId) && u.ativo && u.id !== usuarioId))
    .length;
  if (n === 0)
    throw new ErroNegocio(
      "ULTIMO_ADMIN",
      "O sistema precisa manter ao menos um administrador ativo.",
    );
}

// Cria um usuário e devolve sua senha temporária.
export async function criarUsuario(
  ator: Ator,
  entrada: { nome: string; email: string; perfilId: string },
): Promise<{ id: string; senhaTemporaria: string }> {
  exigirPermissao(ator, "usuarios.gerenciar");
  const dados = validar(esquemaUsuario, entrada);
  const senhaTemporaria = novaSenhaTemporaria();
  const senhaHash = await gerarHashSenha(senhaTemporaria);
  try {
    const id = await db.transacao(async (tx) => {
      await exigirPodeUsarPerfil(tx, ator, dados.perfilId);
      const u = await tx.colecao(usuarios).inserir({ ...dados, senhaHash, trocarSenha: true });
      await registrarAuditoria(tx, {
        ator,
        acao: "usuario.criado",
        entidade: "usuario",
        entidadeId: u.id,
        depois: dados,
      });
      return u.id;
    });
    return { id, senhaTemporaria };
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("EMAIL_DUPLICADO", "Já existe um usuário com este e-mail.");
    throw erro;
  }
}

// Altera o nome ou o perfil de um usuário.
export async function atualizarUsuario(
  ator: Ator,
  entrada: { id: string; nome?: string; perfilId?: string },
): Promise<void> {
  exigirPermissao(ator, "usuarios.gerenciar");
  const dados = validar(
    z.object({
      id: z.uuid(),
      nome: z.string().trim().min(1, "Informe o nome.").optional(),
      perfilId: z.uuid("Selecione um perfil.").optional(),
    }),
    entrada,
  );
  await db.transacao(async (tx) => {
    const { alvo, perfil } = await exigirPodeGerenciarUsuario(tx, ator, dados.id);
    let perfilNovo = perfil;
    if (dados.perfilId && dados.perfilId !== alvo.perfilId) {
      perfilNovo = await exigirPodeUsarPerfil(tx, ator, dados.perfilId);
      if (!perfilNovo.acessoTotal) await garantirOutroAdministrador(tx, dados.id);
    }
    const nome = dados.nome ?? alvo.nome;
    await tx.colecao(usuarios).atualizar(dados.id, { nome, perfilId: perfilNovo.id });
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.atualizado",
      entidade: "usuario",
      entidadeId: dados.id,
      antes: { nome: alvo.nome, perfil: perfil.nome },
      depois: { nome, perfil: perfilNovo.nome },
    });
  });
}

// Desativa um usuário e encerra suas sessões.
export async function desativarUsuario(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "usuarios.gerenciar");
  await db.transacao(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await garantirOutroAdministrador(tx, id);
    await tx.colecao(usuarios).atualizar(id, { ativo: false });
    await tx.colecao(sessoes).remover((s) => s.usuarioId === id);
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.desativado",
      entidade: "usuario",
      entidadeId: id,
    });
  });
}

// Libera de novo o acesso de um usuário desativado.
export async function reativarUsuario(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "usuarios.gerenciar");
  await db.transacao(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await tx.colecao(usuarios).atualizar(id, { ativo: true, tentativasFalhas: 0, bloqueadoAte: null });
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.reativado",
      entidade: "usuario",
      entidadeId: id,
    });
  });
}

// Cria uma nova senha temporária e encerra as sessões do usuário.
export async function gerarSenhaTemporaria(ator: Ator, id: string): Promise<string> {
  exigirPermissao(ator, "usuarios.gerenciar");
  const senha = novaSenhaTemporaria();
  const senhaHash = await gerarHashSenha(senha);
  await db.transacao(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await tx
      .colecao(usuarios)
      .atualizar(id, { senhaHash, trocarSenha: true, tentativasFalhas: 0, bloqueadoAte: null });
    await tx.colecao(sessoes).remover((s) => s.usuarioId === id);
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.senha_temporaria",
      entidade: "usuario",
      entidadeId: id,
    });
  });
  return senha;
}

// Lista os usuários com o nome do perfil.
export async function listarUsuarios(ator: Ator) {
  exigirPermissao(ator, "usuarios.gerenciar");
  const nomePerfil = new Map((await db.colecao(perfis).listar()).map((p) => [p.id, p.nome]));
  return (await db.colecao(usuarios).listar((u) => nomePerfil.has(u.perfilId)))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((u) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      ativo: u.ativo,
      perfilId: u.perfilId,
      perfil: nomePerfil.get(u.perfilId)!,
    }));
}

// Lista os perfis com suas permissões.
export async function listarPerfis(ator: Ator) {
  if (!ator.permissoes.has("perfis.gerenciar")) exigirPermissao(ator, "usuarios.gerenciar");
  const lista = (await db.colecao(perfis).listar()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const linhas = await db.colecao(perfilPermissoes).listar();
  return lista.map((p) => ({
    ...p,
    permissoes: linhas.filter((l) => l.perfilId === p.id).map((l) => l.permissao as Permissao),
  }));
}

// Cria ou edita um perfil e suas permissões.
export async function salvarPerfil(
  ator: Ator,
  entrada: { id?: string; nome: string; permissoes: Permissao[] },
): Promise<{ id: string }> {
  exigirPermissao(ator, "perfis.gerenciar");
  const dados = validar(
    z.object({
      id: z.uuid().optional(),
      nome: z.string().trim().min(1, "Informe o nome."),
      permissoes: z.array(z.enum(PERMISSOES, "Permissão desconhecida.")),
    }),
    entrada,
  );
  try {
    return await db.transacao(async (tx) => {
      exigirAcessoSuficiente(ator, dados.permissoes);
      let perfilId = dados.id;
      let antes: { nome: string; permissoes: Permissao[] } | undefined;
      if (perfilId) {
        const atual = await tx.colecao(perfis).buscar(perfilId);
        if (!atual) throw new ErroNaoEncontrado("Perfil");
        if (atual.sistema)
          throw new ErroNegocio("PERFIL_SISTEMA", "O perfil Administrador não pode ser alterado.");
        const permissoesAntes = await permissoesDoPerfil(atual.id, atual.acessoTotal);
        exigirAcessoSuficiente(ator, permissoesAntes);
        antes = { nome: atual.nome, permissoes: [...permissoesAntes] };
        await tx.colecao(perfis).atualizar(perfilId, { nome: dados.nome });
        await tx.colecao(perfilPermissoes).remover((l) => l.perfilId === perfilId);
      } else {
        perfilId = (await tx.colecao(perfis).inserir({ nome: dados.nome })).id;
      }
      const id = perfilId;
      for (const permissao of dados.permissoes) await tx.colecao(perfilPermissoes).inserir({ perfilId: id, permissao });
      await registrarAuditoria(tx, {
        ator,
        acao: "perfil.salvo",
        entidade: "perfil",
        entidadeId: id,
        antes,
        depois: { nome: dados.nome, permissoes: dados.permissoes },
      });
      return { id };
    });
  } catch (erro) {
    if (ehUnicidade(erro))
      throw new ErroNegocio("PERFIL_DUPLICADO", "Já existe um perfil com este nome.");
    throw erro;
  }
}

// Exclui um perfil que não esteja em uso.
export async function excluirPerfil(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "perfis.gerenciar");
  await db.transacao(async (tx) => {
    const atual = await tx.colecao(perfis).buscar(id);
    if (!atual) throw new ErroNaoEncontrado("Perfil");
    if (atual.sistema)
      throw new ErroNegocio("PERFIL_SISTEMA", "O perfil Administrador não pode ser excluído.");
    exigirAcessoSuficiente(ator, await permissoesDoPerfil(atual.id, atual.acessoTotal));
    const n = (await tx.colecao(usuarios).listar((u) => u.perfilId === id)).length;
    if (n > 0)
      throw new ErroNegocio("PERFIL_EM_USO", "Este perfil está em uso. Mude os usuários antes.");
    await tx.colecao(perfis).remover(id);
    await tx.colecao(perfilPermissoes).remover((l) => l.perfilId === id);
    await registrarAuditoria(tx, {
      ator,
      acao: "perfil.excluido",
      entidade: "perfil",
      entidadeId: id,
      antes: { nome: atual.nome },
    });
  });
}

// Busca o histórico de ações, com filtros e páginas.
export async function listarAuditoria(
  ator: Ator,
  filtros: { entidade?: string; usuarioId?: string; de?: Date; ate?: Date; pagina: number },
) {
  exigirPermissao(ator, "auditoria.ver");
  const filtradas = await db
    .colecao(auditoria)
    .listar(
      (a) =>
        (!filtros.entidade || a.entidade === filtros.entidade) &&
        (!filtros.usuarioId || a.usuarioId === filtros.usuarioId) &&
        (!filtros.de || a.criadoEm >= filtros.de) &&
        (!filtros.ate || a.criadoEm <= filtros.ate),
    );
  const total = filtradas.length;
  const nomeUsuario = new Map((await db.colecao(usuarios).listar()).map((u) => [u.id, u.nome]));
  const nomePerfil = new Map((await db.colecao(perfis).listar()).map((p) => [p.id, p.nome]));
  // Mais recentes primeiro; empate fica com o gravado por último.
  const itens = filtradas
    .reverse()
    .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())
    .slice((filtros.pagina - 1) * PAGINA, filtros.pagina * PAGINA)
    .map((a) => ({
      id: a.id,
      acao: a.acao,
      entidade: a.entidade,
      entidadeId: a.entidadeId,
      antes: a.antes,
      depois: a.depois,
      criadoEm: a.criadoEm,
      usuario: (a.usuarioId && nomeUsuario.get(a.usuarioId)) ?? null,
      alvo:
        (a.entidade === "usuario" ? nomeUsuario.get(a.entidadeId) : undefined) ??
        (a.entidade === "perfil" ? nomePerfil.get(a.entidadeId) : undefined) ??
        null,
    }));
  return { itens, total };
}
