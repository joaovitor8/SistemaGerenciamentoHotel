// O que é: regras de login, sessão, permissão e auditoria.
// Onde é usado: sessao-next.ts, gestao.ts, hotel/service.ts, ações de login, senha e saída,
// src/modules/acesso/instalar-cli.ts e testes/apoio/fabricas.ts.

import { createHash, randomBytes } from "node:crypto";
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
  await tx.colecao(auditoria).inserir({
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
    await tx.transacao(async (t) => {
      if (await t.colecao(perfis).buscar((p) => p.nome === nome)) return;
      const criado = await t
        .colecao(perfis)
        .inserir({ nome, sistema: perfil.acessoTotal, acessoTotal: perfil.acessoTotal });
      for (const permissao of perfil.permissoes)
        await t.colecao(perfilPermissoes).inserir({ perfilId: criado.id, permissao });
    });
  }
}

// Prepara um sistema novo: cria os perfis e o primeiro administrador.
export async function instalar(admin: { nome: string; email: string; senha: string }): Promise<void> {
  validarSenha(admin.senha);
  const email = normalizarEmail(admin.email);
  await db.transacao(async (tx) => {
    await garantirPerfisIniciais(tx);
    const perfil = (await tx.colecao(perfis).buscar((p) => p.nome === "Administrador"))!;
    const existente = await tx.colecao(usuarios).buscar((u) => u.email === email);
    if (existente) return;
    await tx.colecao(usuarios).inserir({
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
  const u = await db.colecao(usuarios).buscar((x) => x.email === normalizarEmail(email));

  if (!u || !u.ativo) {
    await verificarFicticio(senha);
    throw new ErroNegocio("LOGIN_INVALIDO", CREDENCIAIS_INVALIDAS);
  }
  if (u.bloqueadoAte && u.bloqueadoAte > agora) {
    await verificarFicticio(senha);
    throw new ErroNegocio("LOGIN_BLOQUEADO", CREDENCIAIS_INVALIDAS);
  }

  if (!(await verificarSenha(u.senhaHash, senha))) {
    await db.transacao(async (tx) => {
      // Relê dentro da transação: falhas em paralelo não podem apagar um bloqueio que acabou de começar.
      const atual = await tx.colecao(usuarios).buscar(u.id);
      if (!atual || (atual.bloqueadoAte && atual.bloqueadoAte > agora)) return;
      const bloqueia = atual.tentativasFalhas + 1 >= MAX_TENTATIVAS;
      await tx.colecao(usuarios).atualizar(u.id, {
        tentativasFalhas: bloqueia ? 0 : atual.tentativasFalhas + 1,
        bloqueadoAte: bloqueia ? new Date(agora.getTime() + BLOQUEIO_MS) : null,
      });
    });
    throw new ErroNegocio("LOGIN_INVALIDO", CREDENCIAIS_INVALIDAS);
  }

  await db.colecao(usuarios).atualizar(u.id, { tentativasFalhas: 0, bloqueadoAte: null });
  return { token: await abrirSessao(u.id, agora), trocarSenha: u.trocarSenha };
}

// Modo demonstração: entra numa conta de demonstração sem senha. Só com DEMO=1 e só nas contas da lista.
export async function entrarDemonstracao(email: string, agora: Date = new Date()): Promise<string> {
  if (!modoDemo()) throw new ErroPermissao();
  if (!ehContaDemo(email)) throw new ErroNegocio("CONTA_DEMO_INVALIDA", "Esta não é uma conta de demonstração.");
  const u = await db.colecao(usuarios).buscar((x) => x.email === normalizarEmail(email));
  if (!u || !u.ativo)
    throw new ErroNegocio("DEMO_SEM_DADOS", "Os dados de demonstração ainda não foram criados. Tente de novo em alguns minutos.");
  return abrirSessao(u.id, agora);
}

// Cria uma sessão e devolve o token para o cookie.
export async function abrirSessao(usuarioId: string, agora: Date = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.colecao(sessoes).inserir({ tokenHash: hashDoToken(token), usuarioId, ultimoUso: agora });
  return token;
}

// Lista as permissões de um perfil.
export async function permissoesDoPerfil(perfilId: string, acessoTotal: boolean): Promise<Set<Permissao>> {
  if (acessoTotal) return new Set(PERMISSOES);
  const linhas = await db.colecao(perfilPermissoes).listar((l) => l.perfilId === perfilId);
  const validas = new Set<string>(PERMISSOES);
  return new Set(linhas.map((l) => l.permissao).filter((p): p is Permissao => validas.has(p)));
}

// Descobre quem é o usuário pelo token. Devolve null se a sessão não for válida.
export async function atorDaSessao(
  token: string,
  agora: Date = new Date(),
): Promise<(Ator & { trocarSenha: boolean }) | null> {
  const tokenHash = hashDoToken(token);
  const sessao = await db.colecao(sessoes).buscar((x) => x.tokenHash === tokenHash);
  const u = sessao && (await db.colecao(usuarios).buscar(sessao.usuarioId));
  const perfil = u && (await db.colecao(perfis).buscar(u.perfilId));
  if (!sessao || !u || !perfil) return null;
  const s = {
    usuarioId: u.id,
    nome: u.nome,
    email: u.email,
    ativo: u.ativo,
    trocarSenha: u.trocarSenha,
    perfilId: perfil.id,
    acessoTotal: perfil.acessoTotal,
    ultimoUso: sessao.ultimoUso,
  };

  const ocioso = agora.getTime() - s.ultimoUso.getTime();
  if (!s.ativo || ocioso > SESSAO_OCIOSA_MS) {
    await db.colecao(sessoes).remover((x) => x.tokenHash === tokenHash);
    return null;
  }
  if (ocioso > ATUALIZAR_USO_MS)
    await db.colecao(sessoes).atualizar((x) => x.tokenHash === tokenHash, { ultimoUso: agora });

  const permissoes = await permissoesDoPerfil(s.perfilId, s.acessoTotal);
  if (modoDemo() && ehContaDemo(s.email)) for (const p of BLOQUEADAS_NA_DEMO) permissoes.delete(p);
  return { usuarioId: s.usuarioId, nome: s.nome, trocarSenha: s.trocarSenha, permissoes };
}

// Encerra uma sessão, como no botão Sair.
export async function encerrarSessao(token: string): Promise<void> {
  const tokenHash = hashDoToken(token);
  await db.colecao(sessoes).remover((x) => x.tokenHash === tokenHash);
}

// Troca a senha do usuário e encerra todas as suas sessões.
export async function trocarSenha(ator: Ator, atual: string, nova: string): Promise<void> {
  validarSenha(nova, "nova");
  if (atual === nova) throw new ErroValidacao({ nova: "A nova senha precisa ser diferente." });
  const u = await db.colecao(usuarios).buscar(ator.usuarioId);
  if (!u) throw new ErroNaoEncontrado("Usuário");
  // Na demonstração pública, um visitante não pode trancar a conta para o próximo.
  if (modoDemo() && ehContaDemo(u.email))
    throw new ErroNegocio("DEMO_SENHA_FIXA", "No ambiente de demonstração a senha não pode ser trocada.");
  if (!(await verificarSenha(u.senhaHash, atual)))
    throw new ErroNegocio("SENHA_ATUAL_INCORRETA", "A senha atual está incorreta.");
  const senhaHash = await gerarHashSenha(nova);
  await db.transacao(async (tx) => {
    await tx.colecao(usuarios).atualizar(u.id, { senhaHash, trocarSenha: false });
    await tx.colecao(sessoes).remover((x) => x.usuarioId === u.id);
    await registrarAuditoria(tx, {
      ator,
      acao: "usuario.troca_senha",
      entidade: "usuario",
      entidadeId: u.id,
    });
  });
}
