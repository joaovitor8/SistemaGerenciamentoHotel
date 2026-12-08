// O que é: a declaração de uma coleção (uma "tabela" gravada em <pasta>/<nome>.json) e suas regras.
// Onde é usado: nos schema.ts de cada módulo e em src/lib/db/armazem.ts.

// Registro com valores iguais nos campos (e, se houver, só onde `quando` é verdadeiro) não pode repetir.
export type Unico<T> = { nome: string; campos: (keyof T)[]; quando?: (d: T) => boolean };

export type DefColecao<T> = {
  nome: string;
  chave: (keyof T)[];
  datas: (keyof T)[];
  padroes: () => Partial<T>;
  unicos: Unico<T>[];
};

export function colecao<T>(nome: string, opcoes: Partial<Omit<DefColecao<T>, "nome">> = {}): DefColecao<T> {
  return {
    nome,
    chave: opcoes.chave ?? (["id"] as (keyof T)[]),
    datas: opcoes.datas ?? [],
    padroes: opcoes.padroes ?? (() => ({})),
    unicos: opcoes.unicos ?? [],
  };
}

// Um id ou uma condição.
export type Filtro<T> = string | ((d: T) => boolean);

export interface Colecao<T> {
  listar(filtro?: (d: T) => boolean): Promise<T[]>;
  buscar(filtro: Filtro<T>): Promise<T | undefined>;
  inserir(doc: Partial<T>): Promise<T>;
  atualizar(filtro: Filtro<T>, mudancas: Partial<T>): Promise<T[]>;
  remover(filtro: Filtro<T>): Promise<T[]>;
}

// Valor repetido numa restrição de unicidade.
export class ErroUnico extends Error {
  constructor(public readonly restricao: string) {
    super(`Valor repetido (${restricao}).`);
    this.name = "ErroUnico";
  }
}

// Diz se dois registros são o mesmo, pela chave.
export function mesmaChave<T>(def: DefColecao<T>, a: T, b: T): boolean {
  return def.chave.every((k) => a[k] === b[k]);
}

// Lança ErroUnico se `doc` repetir alguma restrição com outro registro da lista.
export function conferirUnicos<T>(def: DefColecao<T>, lista: T[], doc: T): void {
  for (const u of def.unicos) {
    const vale = (d: T) => u.campos.every((c) => d[c] !== null && d[c] !== undefined) && (u.quando?.(d) ?? true);
    if (!vale(doc)) continue;
    const repetido = lista.some(
      (outro) => !mesmaChave(def, outro, doc) && vale(outro) && u.campos.every((c) => outro[c] === doc[c]),
    );
    if (repetido) throw new ErroUnico(u.nome);
  }
}

// O tipo do registro de uma coleção: DocDe<typeof reservas>.
export type DocDe<C> = C extends DefColecao<infer T> ? T : never;
