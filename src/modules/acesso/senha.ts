import { hash, verify } from "@node-rs/argon2";

export const TAMANHO_MINIMO_SENHA = 10;

export function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha);
}

export function verificarSenha(hashGravado: string, senha: string): Promise<boolean> {
  return verify(hashGravado, senha);
}
