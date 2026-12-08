// O que é: as coleções de acesso (arquivos dados/<nome>.json).
// Onde é usado: acesso/service.ts, acesso/gestao.ts e testes/apoio.

import { colecao } from "@/lib/db/colecao";

export const perfis = colecao<{ id: string; nome: string; sistema: boolean; acessoTotal: boolean }>("perfis", {
  padroes: () => ({ sistema: false, acessoTotal: false }),
  unicos: [{ nome: "perfis_nome_unique", campos: ["nome"] }],
});

export const perfilPermissoes = colecao<{ perfilId: string; permissao: string }>("perfil_permissoes", {
  chave: ["perfilId", "permissao"],
});

export const usuarios = colecao<{
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  perfilId: string;
  ativo: boolean;
  trocarSenha: boolean;
  tentativasFalhas: number;
  bloqueadoAte: Date | null;
  criadoEm: Date;
}>("usuarios", {
  datas: ["bloqueadoAte", "criadoEm"],
  padroes: () => ({ ativo: true, trocarSenha: false, tentativasFalhas: 0, bloqueadoAte: null, criadoEm: new Date() }),
  unicos: [{ nome: "usuarios_email_unique", campos: ["email"] }],
});

export const sessoes = colecao<{ id: string; tokenHash: string; usuarioId: string; ultimoUso: Date; criadoEm: Date }>(
  "sessoes",
  {
    datas: ["ultimoUso", "criadoEm"],
    padroes: () => ({ ultimoUso: new Date(), criadoEm: new Date() }),
    unicos: [{ nome: "sessoes_token_hash_unique", campos: ["tokenHash"] }],
  },
);

export const auditoria = colecao<{
  id: string;
  usuarioId: string | null;
  acao: string;
  entidade: string;
  entidadeId: string;
  antes: unknown;
  depois: unknown;
  criadoEm: Date;
}>("auditoria", {
  datas: ["criadoEm"],
  padroes: () => ({ usuarioId: null, antes: null, depois: null, criadoEm: new Date() }),
});
