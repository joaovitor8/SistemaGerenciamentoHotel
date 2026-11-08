// O que é: cria e confere o hash das senhas com Argon2.
// Onde é usado: acesso/service.ts, acesso/gestao.ts e testes/apoio/fabricas.ts.

import { hash, verify } from "@node-rs/argon2";

// Quantidade mínima de caracteres de uma senha.
export const TAMANHO_MINIMO_SENHA = 10;

// Transforma a senha em um hash para gravar no banco.
export function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha);
}

// Confere se a senha digitada corresponde ao hash gravado.
export function verificarSenha(hashGravado: string, senha: string): Promise<boolean> {
  return verify(hashGravado, senha);
}
