// O que é: o banco do sistema: coleções gravadas em arquivos JSON na pasta DADOS_DIR (padrão ./dados).
// Onde é usado: em todos os serviços, na rota /api/saude e nos testes.

import { Armazem, type Acesso } from "./armazem";

// O recarregamento do `next dev` reavalia este módulo; reaproveita o mesmo armazém (e o mesmo cache e fila).
const global_ = globalThis as unknown as { armazemHotel?: Armazem };
export const db = global_.armazemHotel ?? new Armazem(process.env.DADOS_DIR ?? "dados");
global_.armazemHotel = db;

// O banco fora de transação.
export type Database = Armazem;
// O banco dentro de uma transação.
export type Transacao = Acesso;
// Aceita os dois: permite que um serviço rode dentro ou fora de transação.
export type Db = Acesso;

export { ErroUnico, type DocDe } from "./colecao";
