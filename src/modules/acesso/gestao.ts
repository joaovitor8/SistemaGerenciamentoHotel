// O que é: administração de usuários, perfis e consulta da auditoria.
// Onde é usado: telas e ações em src/app/(painel)/admin/usuarios, perfis e auditoria.

import { randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db, type Db, type Transacao } from "@/lib/db";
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

// Diz se o erro do banco foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23505";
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
  const [perfil] = await tx.select().from(perfis).where(eq(perfis.id, perfilId));
  if (!perfil) throw new ErroNaoEncontrado("Perfil");
  exigirAcessoSuficiente(ator, await permissoesDoPerfil(perfil.id, perfil.acessoTotal));
  return perfil;
}

// Busca o usuário e confere se a pessoa pode gerenciá-lo.
async function exigirPodeGerenciarUsuario(tx: Db, ator: Ator, usuarioId: string) {
  const [alvo] = await tx.select().from(usuarios).where(eq(usuarios.id, usuarioId));
  if (!alvo) throw new ErroNaoEncontrado("Usuário");
  const perfil = await exigirPodeUsarPerfil(tx, ator, alvo.perfilId);
  return { alvo, perfil };
}

// Impede que o sistema fique sem nenhum administrador ativo.
// Trava o perfil para dois administradores não se removerem ao mesmo tempo.
async function garantirOutroAdministrador(tx: Transacao, usuarioId: string): Promise<void> {
  const [alvo] = await tx
    .select({ acessoTotal: perfis.acessoTotal, perfilId: perfis.id, ativo: usuarios.ativo })
    .from(usuarios)
    .innerJoin(perfis, eq(perfis.id, usuarios.perfilId))
    .where(eq(usuarios.id, usuarioId));
  if (!alvo) throw new ErroNaoEncontrado("Usuário");
  if (!alvo.acessoTotal || !alvo.ativo) return;
  await tx.select({ id: perfis.id }).from(perfis).where(eq(perfis.id, alvo.perfilId)).for("update");
  const [{ n }] = await tx
    .select({ n: count() })
    .from(usuarios)
    .innerJoin(perfis, eq(perfis.id, usuarios.perfilId))
    .where(and(eq(perfis.acessoTotal, true), eq(usuarios.ativo, true), ne(usuarios.id, usuarioId)));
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
    const id = await db.transaction(async (tx) => {
      await exigirPodeUsarPerfil(tx, ator, dados.perfilId);
      const [u] = await tx
        .insert(usuarios)
        .values({ ...dados, senhaHash, trocarSenha: true })
        .returning({ id: usuarios.id });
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
  await db.transaction(async (tx) => {
    const { alvo, perfil } = await exigirPodeGerenciarUsuario(tx, ator, dados.id);
    let perfilNovo = perfil;
    if (dados.perfilId && dados.perfilId !== alvo.perfilId) {
      perfilNovo = await exigirPodeUsarPerfil(tx, ator, dados.perfilId);
      if (!perfilNovo.acessoTotal) await garantirOutroAdministrador(tx, dados.id);
    }
    const nome = dados.nome ?? alvo.nome;
    await tx.update(usuarios).set({ nome, perfilId: perfilNovo.id }).where(eq(usuarios.id, dados.id));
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
  await db.transaction(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await garantirOutroAdministrador(tx, id);
    await tx.update(usuarios).set({ ativo: false }).where(eq(usuarios.id, id));
    await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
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
  await db.transaction(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await tx
      .update(usuarios)
      .set({ ativo: true, tentativasFalhas: 0, bloqueadoAte: null })
      .where(eq(usuarios.id, id));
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
  await db.transaction(async (tx) => {
    await exigirPodeGerenciarUsuario(tx, ator, id);
    await tx
      .update(usuarios)
      .set({ senhaHash, trocarSenha: true, tentativasFalhas: 0, bloqueadoAte: null })
      .where(eq(usuarios.id, id));
    await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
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
  return db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      email: usuarios.email,
      ativo: usuarios.ativo,
      perfilId: usuarios.perfilId,
      perfil: perfis.nome,
    })
    .from(usuarios)
    .innerJoin(perfis, eq(perfis.id, usuarios.perfilId))
    .orderBy(usuarios.nome);
}

// Lista os perfis com suas permissões.
export async function listarPerfis(ator: Ator) {
  if (!ator.permissoes.has("perfis.gerenciar")) exigirPermissao(ator, "usuarios.gerenciar");
  const lista = await db.select().from(perfis).orderBy(perfis.nome);
  const linhas = await db.select().from(perfilPermissoes);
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
    return await db.transaction(async (tx) => {
      exigirAcessoSuficiente(ator, dados.permissoes);
      let perfilId = dados.id;
      let antes: { nome: string; permissoes: Permissao[] } | undefined;
      if (perfilId) {
        const [atual] = await tx.select().from(perfis).where(eq(perfis.id, perfilId));
        if (!atual) throw new ErroNaoEncontrado("Perfil");
        if (atual.sistema)
          throw new ErroNegocio("PERFIL_SISTEMA", "O perfil Administrador não pode ser alterado.");
        const permissoesAntes = await permissoesDoPerfil(atual.id, atual.acessoTotal);
        exigirAcessoSuficiente(ator, permissoesAntes);
        antes = { nome: atual.nome, permissoes: [...permissoesAntes] };
        await tx.update(perfis).set({ nome: dados.nome }).where(eq(perfis.id, perfilId));
        await tx.delete(perfilPermissoes).where(eq(perfilPermissoes.perfilId, perfilId));
      } else {
        const [novo] = await tx
          .insert(perfis)
          .values({ nome: dados.nome })
          .returning({ id: perfis.id });
        perfilId = novo.id;
      }
      const id = perfilId;
      if (dados.permissoes.length > 0)
        await tx
          .insert(perfilPermissoes)
          .values(dados.permissoes.map((permissao) => ({ perfilId: id, permissao })));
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
  await db.transaction(async (tx) => {
    const [atual] = await tx.select().from(perfis).where(eq(perfis.id, id));
    if (!atual) throw new ErroNaoEncontrado("Perfil");
    if (atual.sistema)
      throw new ErroNegocio("PERFIL_SISTEMA", "O perfil Administrador não pode ser excluído.");
    exigirAcessoSuficiente(ator, await permissoesDoPerfil(atual.id, atual.acessoTotal));
    const [{ n }] = await tx.select({ n: count() }).from(usuarios).where(eq(usuarios.perfilId, id));
    if (n > 0)
      throw new ErroNegocio("PERFIL_EM_USO", "Este perfil está em uso. Mude os usuários antes.");
    await tx.delete(perfis).where(eq(perfis.id, id));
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
  const onde = and(
    filtros.entidade ? eq(auditoria.entidade, filtros.entidade) : undefined,
    filtros.usuarioId ? eq(auditoria.usuarioId, filtros.usuarioId) : undefined,
    filtros.de ? gte(auditoria.criadoEm, filtros.de) : undefined,
    filtros.ate ? lte(auditoria.criadoEm, filtros.ate) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(auditoria).where(onde);
  const alvoUsuario = alias(usuarios, "alvo_usuario");
  const alvoPerfil = alias(perfis, "alvo_perfil");
  const itens = await db
    .select({
      id: auditoria.id,
      acao: auditoria.acao,
      entidade: auditoria.entidade,
      entidadeId: auditoria.entidadeId,
      antes: auditoria.antes,
      depois: auditoria.depois,
      criadoEm: auditoria.criadoEm,
      usuario: usuarios.nome,
      alvo: sql<string | null>`coalesce(${alvoUsuario.nome}, ${alvoPerfil.nome})`,
    })
    .from(auditoria)
    .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
    .leftJoin(
      alvoUsuario,
      and(eq(auditoria.entidade, "usuario"), eq(auditoria.entidadeId, sql`${alvoUsuario.id}::text`)),
    )
    .leftJoin(
      alvoPerfil,
      and(eq(auditoria.entidade, "perfil"), eq(auditoria.entidadeId, sql`${alvoPerfil.id}::text`)),
    )
    .where(onde)
    .orderBy(desc(auditoria.criadoEm))
    .limit(PAGINA)
    .offset((filtros.pagina - 1) * PAGINA);
  return { itens, total };
}
