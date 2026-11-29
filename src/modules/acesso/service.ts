// O que é: regras de login, sessão, permissão e auditoria.
// Onde é usado: sessao-next.ts, gestao.ts, hotel/service.ts, ações de login, senha e saída,
// src/modules/acesso/instalar-cli.ts e testes/apoio/fabricas.ts.

import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db, type Db } from "@/lib/db";
import { BLOQUEADAS_NA_DEMO, ehContaDemo, modoDemo } from "@/lib/demo";
import { ErroNaoEncontrado, ErroNegocio, ErroPermissao, ErroValidacao } from "@/lib/erros";
import { PERFIS_INICIAIS, PERMISSOES, type Permissao } from "./permissoes";
import { auditoria, perfilPermissoes, perfis, sessoes, usuarios } from "./schema";
import { gerarHashSenha, TAMANHO_MINIMO_SENHA, verificarSenha } from "./senha";

// Quem está fazendo a ação e o que essa pessoa pode fazer.
export type Ator = { usuarioId: string; nome: string; permissoes: ReadonlySet<Permissao> };

// Lança ErroPermissao se a pessoa não tiver a permissão.
export function exigirPermissao(ator: Ator, permissao: Permissao): void {
  if (!ator.permissoes.has(permissao)) throw new ErroPermissao();
}

// Lança ErroPermissao se a pessoa não tiver nenhuma das permissões.
export function exigirAlgumaPermissao(ator: Ator, permissoes: readonly Permissao[]): void {
  if (!permissoes.some((p) => ator.permissoes.has(p))) throw new ErroPermissao();
}

// Grava uma ação sensível no histórico.
export async function registrarAuditoria(
  tx: Db,
  ev: {
    ator: Ator | null;
    acao: string;
    entidade: string;
    entidadeId: string;
    antes?: unknown;
    depois?: unknown;
  },
): Promise<void> {
  await tx.insert(auditoria).values({
    usuarioId: ev.ator?.usuarioId ?? null,
    acao: ev.acao,
    entidade: ev.entidade,
    entidadeId: ev.entidadeId,
    antes: ev.antes ?? null,
    depois: ev.depois ?? null,
  });
}

// Tira espaços e deixa o e-mail em minúsculas.
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Lança erro se a senha for curta demais.
export function validarSenha(senha: string, campo = "senha"): void {
  if (senha.length < TAMANHO_MINIMO_SENHA)
    throw new ErroValidacao({ [campo]: `Use ao menos ${TAMANHO_MINIMO_SENHA} caracteres.` });
}

// Cria os perfis iniciais que ainda não existem.
export async function garantirPerfisIniciais(tx: Db = db): Promise<void> {
  for (const [nome, perfil] of Object.entries(PERFIS_INICIAIS)) {
    const [criado] = await tx
      .insert(perfis)
      .values({ nome, sistema: perfil.acessoTotal, acessoTotal: perfil.acessoTotal })
      .onConflictDoNothing({ target: perfis.nome })
      .returning({ id: perfis.id });
    if (criado && perfil.permissoes.length > 0)
      await tx
        .insert(perfilPermissoes)
        .values(perfil.permissoes.map((permissao) => ({ perfilId: criado.id, permissao })));
  }
}

// Prepara um sistema novo: cria os perfis e o primeiro administrador.
export async function instalar(admin: { nome: string; email: string; senha: string }): Promise<void> {
  validarSenha(admin.senha);
  const email = normalizarEmail(admin.email);
  await db.transaction(async (tx) => {
    await garantirPerfisIniciais(tx);
    const [perfil] = await tx.select().from(perfis).where(eq(perfis.nome, "Administrador"));
    const [existente] = await tx.select().from(usuarios).where(eq(usuarios.email, email));
    if (existente) return;
    await tx.insert(usuarios).values({
      nome: admin.nome,
      email,
      senhaHash: await gerarHashSenha(admin.senha),
      perfilId: perfil.id,
    });
  });
}

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MS = 15 * 60_000;
const SESSAO_OCIOSA_MS = 12 * 3_600_000;
const ATUALIZAR_USO_MS = 60_000;

// A mesma resposta para senha errada, conta inexistente e conta bloqueada.
const CREDENCIAIS_INVALIDAS =
  "E-mail ou senha incorretos. Após várias tentativas, o acesso fica bloqueado por 15 minutos.";

// Calcula o hash do token. O banco nunca guarda o token original.
function hashDoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Confere a senha contra um hash falso, só para gastar o mesmo tempo.
// Hash descartável: conta inexistente leva o mesmo tempo que senha errada.
let hashFicticio: Promise<string> | undefined;
function verificarFicticio(senha: string): Promise<boolean> {
  hashFicticio ??= gerarHashSenha(randomBytes(32).toString("hex"));
  return hashFicticio.then((h) => verificarSenha(h, senha));
}

// Faz o login: confere e-mail e senha, controla o bloqueio e abre a sessão.
export async function autenticar(
  email: string,
  senha: string,
  agora: Date = new Date(),
): Promise<{ token: string; trocarSenha: boolean }> {
  const [u] = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.email, normalizarEmail(email)));

  if (!u || !u.ativo) {
    await verificarFicticio(senha);
    throw new ErroNegocio("LOGIN_INVALIDO", CREDENCIAIS_INVALIDAS);
  }
  if (u.bloqueadoAte && u.bloqueadoAte > agora) {
    await verificarFicticio(senha);
    throw new ErroNegocio("LOGIN_BLOQUEADO", CREDENCIAIS_INVALIDAS);
  }

  if (!(await verificarSenha(u.senhaHash, senha))) {
    await db
      .update(usuarios)
      .set({
        tentativasFalhas: sql`case when ${usuarios.tentativasFalhas} + 1 >= ${MAX_TENTATIVAS} then 0 else ${usuarios.tentativasFalhas} + 1 end`,
        bloqueadoAte: sql`case when ${usuarios.tentativasFalhas} + 1 >= ${MAX_TENTATIVAS} then ${new Date(agora.getTime() + BLOQUEIO_MS).toISOString()}::timestamptz else null end`,
      })
      // Falhas em paralelo não podem apagar um bloqueio que acabou de começar.
      .where(
        and(
          eq(usuarios.id, u.id),
          or(isNull(usuarios.bloqueadoAte), lte(usuarios.bloqueadoAte, agora)),
        ),
      );
    throw new ErroNegocio("LOGIN_INVALIDO", CREDENCIAIS_INVALIDAS);
  }

  await db
    .update(usuarios)
    .set({ tentativasFalhas: 0, bloqueadoAte: null })
    .where(eq(usuarios.id, u.id));
  return { token: await abrirSessao(u.id, agora), trocarSenha: u.trocarSenha };
}

// Modo demonstração: entra numa conta de demonstração sem senha. Só com DEMO=1 e só nas contas da lista.
export async function entrarDemonstracao(email: string, agora: Date = new Date()): Promise<string> {
  if (!modoDemo()) throw new ErroPermissao();
  if (!ehContaDemo(email)) throw new ErroNegocio("CONTA_DEMO_INVALIDA", "Esta não é uma conta de demonstração.");
  const [u] = await db.select().from(usuarios).where(eq(usuarios.email, normalizarEmail(email)));
  if (!u || !u.ativo)
    throw new ErroNegocio("DEMO_SEM_DADOS", "Os dados de demonstração ainda não foram criados. Tente de novo em alguns minutos.");
  return abrirSessao(u.id, agora);
}

// Cria uma sessão e devolve o token para o cookie.
export async function abrirSessao(usuarioId: string, agora: Date = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessoes).values({ tokenHash: hashDoToken(token), usuarioId, ultimoUso: agora });
  return token;
}

// Lista as permissões de um perfil.
export async function permissoesDoPerfil(perfilId: string, acessoTotal: boolean): Promise<Set<Permissao>> {
  if (acessoTotal) return new Set(PERMISSOES);
  const linhas = await db
    .select({ permissao: perfilPermissoes.permissao })
    .from(perfilPermissoes)
    .where(eq(perfilPermissoes.perfilId, perfilId));
  const validas = new Set<string>(PERMISSOES);
  return new Set(linhas.map((l) => l.permissao).filter((p): p is Permissao => validas.has(p)));
}

// Descobre quem é o usuário pelo token. Devolve null se a sessão não for válida.
export async function atorDaSessao(
  token: string,
  agora: Date = new Date(),
): Promise<(Ator & { trocarSenha: boolean }) | null> {
  const tokenHash = hashDoToken(token);
  const [s] = await db
    .select({
      usuarioId: usuarios.id,
      nome: usuarios.nome,
      email: usuarios.email,
      ativo: usuarios.ativo,
      trocarSenha: usuarios.trocarSenha,
      perfilId: perfis.id,
      acessoTotal: perfis.acessoTotal,
      ultimoUso: sessoes.ultimoUso,
    })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .innerJoin(perfis, eq(perfis.id, usuarios.perfilId))
    .where(eq(sessoes.tokenHash, tokenHash));
  if (!s) return null;

  const ocioso = agora.getTime() - s.ultimoUso.getTime();
  if (!s.ativo || ocioso > SESSAO_OCIOSA_MS) {
    await db.delete(sessoes).where(eq(sessoes.tokenHash, tokenHash));
    return null;
  }
  if (ocioso > ATUALIZAR_USO_MS)
    await db.update(sessoes).set({ ultimoUso: agora }).where(eq(sessoes.tokenHash, tokenHash));

  const permissoes = await permissoesDoPerfil(s.perfilId, s.acessoTotal);
  if (modoDemo() && ehContaDemo(s.email)) for (const p of BLOQUEADAS_NA_DEMO) permissoes.delete(p);
  return { usuarioId: s.usuarioId, nome: s.nome, trocarSenha: s.trocarSenha, permissoes };
}

// Encerra uma sessão, como no botão Sair.
export async function encerrarSessao(token: string): Promise<void> {
  await db.delete(sessoes).where(eq(sessoes.tokenHash, hashDoToken(token)));
}

// Troca a senha do usuário e encerra todas as suas sessões.
export async function trocarSenha(ator: Ator, atual: string, nova: string): Promise<void> {
  validarSenha(nova, "nova");
  if (atual === nova) throw new ErroValidacao({ nova: "A nova senha precisa ser diferente." });
  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, ator.usuarioId));
  if (!u) throw new ErroNaoEncontrado("Usuário");
  // Na demonstração pública, um visitante não pode trancar a conta para o próximo.
  if (modoDemo() && ehContaDemo(u.email))
    throw new ErroNegocio("DEMO_SENHA_FIXA", "No ambiente de demonstração a senha não pode ser trocada.");
  if (!(await verificarSenha(u.senhaHash, atual)))
    throw new ErroNegocio("SENHA_ATUAL_INCORRETA", "A senha atual está incorreta.");
  const senhaHash = await gerarHashSenha(nova);
  await db.transaction(async (tx) => {
    await tx.update(usuarios).set({ senhaHash, trocarSenha: false }).where(eq(usuarios.id, u.id));
    await tx.delete(sessoes).where(eq(sessoes.usuarioId, u.id));
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.troca_senha",
      entidade: "usuario",
      entidadeId: u.id,
    });
  });
}
