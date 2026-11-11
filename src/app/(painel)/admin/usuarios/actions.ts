// O que é: as ações sobre usuários.
// Onde é usado: admin/usuarios/formularios.tsx.

"use server";

import { revalidatePath } from "next/cache";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import {
  atualizarUsuario,
  criarUsuario,
  desativarUsuario,
  gerarSenhaTemporaria,
  reativarUsuario,
} from "@/modules/acesso/gestao";
import { obterAtor } from "@/modules/acesso/sessao-next";

const ROTA = "/admin/usuarios";

// Resposta de uma ação que gerou senha temporária.
type ComSenha = { senha: string };

// Cria o usuário e devolve a senha temporária.
export async function criarUsuarioAcao(
  _e: ResultadoAcao<ComSenha> | null,
  d: FormData,
): Promise<ResultadoAcao<ComSenha>> {
  return executarAcao(async () => {
    const { senhaTemporaria } = await criarUsuario(await obterAtor(), {
      nome: String(d.get("nome") ?? ""),
      email: String(d.get("email") ?? ""),
      perfilId: String(d.get("perfilId") ?? ""),
    });
    revalidatePath(ROTA);
    return { senha: senhaTemporaria };
  });
}

// Muda o perfil do usuário.
export async function mudarPerfilAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    await atualizarUsuario(await obterAtor(), {
      id: String(d.get("id")),
      perfilId: String(d.get("perfilId")),
    });
    revalidatePath(ROTA);
  });
}

// Desativa o usuário ativo, ou reativa o desativado.
export async function alternarAtivoAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const ator = await obterAtor();
    const id = String(d.get("id"));
    if (d.get("ativo") === "true") await desativarUsuario(ator, id);
    else await reativarUsuario(ator, id);
    revalidatePath(ROTA);
  });
}

// Gera uma nova senha temporária.
export async function senhaTemporariaAcao(
  _e: ResultadoAcao<ComSenha> | null,
  d: FormData,
): Promise<ResultadoAcao<ComSenha>> {
  return executarAcao(async () => ({
    senha: await gerarSenhaTemporaria(await obterAtor(), String(d.get("id"))),
  }));
}
