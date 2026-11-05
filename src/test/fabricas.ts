import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import type { Permissao } from "@/modules/acesso/permissoes";
import { perfis, usuarios } from "@/modules/acesso/schema";
import { gerarHashSenha } from "@/modules/acesso/senha";
import { garantirPerfisIniciais, type Ator } from "@/modules/acesso/service";

export function atorCom(...permissoes: Permissao[]): Ator {
  return { usuarioId: randomUUID(), nome: "Teste", permissoes: new Set(permissoes) };
}

export async function novoUsuario(perfil = "Recepção") {
  await garantirPerfisIniciais();
  const [p] = await db.select().from(perfis).where(eq(perfis.nome, perfil));
  const senha = "senhasegura1";
  const email = `u${randomUUID().slice(0, 8)}@teste.com`;
  const [u] = await db
    .insert(usuarios)
    .values({ nome: `Usuário ${perfil}`, email, senhaHash: await gerarHashSenha(senha), perfilId: p.id })
    .returning({ id: usuarios.id });
  return { id: u.id, email, senha };
}
