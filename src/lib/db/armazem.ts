// O que é: guarda as coleções em arquivos <pasta>/<nome>.json, com transações tudo-ou-nada.
// Onde é usado: src/lib/db/index.ts (o `db` do sistema) e nos testes.
//
// Como funciona:
// - Cada coleção fica em memória depois da primeira leitura; toda leitura devolve uma cópia.
// - Transações rodam uma por vez (fila no processo + arquivo .trava entre processos) e trabalham em cópias;
//   só no fim, se nada falhou, os arquivos que mudaram são gravados (primeiro .tmp, depois renomeados).
// - A cada gravação o arquivo .versao muda; quem lê confere a versão e recarrega se outro processo gravou.

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { type Colecao, conferirUnicos, type DefColecao, ErroUnico, type Filtro, mesmaChave } from "./colecao";

export interface Acesso {
  colecao<T>(def: DefColecao<T>): Colecao<T>;
  transacao<R>(fn: (tx: Acesso) => Promise<R>): Promise<R>;
}

type Lista = Record<string, unknown>[];

const TRAVA_ABANDONADA_MS = 30_000;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const codigo = (e: unknown) => (e as { code?: string }).code;

// Tira as chaves com undefined, como o banco fazia ("não informado" = usa o padrão / não muda).
function semIndefinidos<T>(doc: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function casa<T>(filtro: Filtro<T> | undefined): (d: T) => boolean {
  if (filtro === undefined) return () => true;
  if (typeof filtro === "string") return (d) => (d as { id?: string }).id === filtro;
  return filtro;
}

// Renomeia por cima; no Windows o destino pode estar aberto por um instante (antivírus, leitor).
async function renomear(de: string, para: string) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await rename(de, para);
    } catch (e) {
      if (tentativa >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(codigo(e) ?? "")) throw e;
      await esperar(25);
    }
  }
}

export class Armazem implements Acesso {
  private cache = new Map<string, Lista>();
  private versaoVista: string | undefined;
  private fila: Promise<unknown> = Promise.resolve();
  private atual = new AsyncLocalStorage<Transacao>();

  constructor(readonly pasta: string) {}

  colecao<T>(def: DefColecao<T>): Colecao<T> {
    const ler = async () => {
      await this.conferirVersao();
      return (await this.carregar(def)) as T[];
    };
    const escrever = <R>(fn: (c: Colecao<T>) => Promise<R>) => this.transacao((tx) => fn(tx.colecao(def)));
    return {
      listar: async (filtro) => structuredClone((await ler()).filter(casa(filtro))),
      buscar: async (filtro) => structuredClone((await ler()).find(casa(filtro))),
      inserir: (doc) => escrever((c) => c.inserir(doc)),
      atualizar: (filtro, mudancas) => escrever((c) => c.atualizar(filtro, mudancas)),
      remover: (filtro) => escrever((c) => c.remover(filtro)),
    };
  }

  async transacao<R>(fn: (tx: Acesso) => Promise<R>): Promise<R> {
    // Já dentro de uma transação (mesmo chamando pelo `db`): vira transação interna, sem entrar na fila.
    const corrente = this.atual.getStore();
    if (corrente) return corrente.transacao(fn);

    const executar = async () => {
      const soltar = await this.travar();
      try {
        await this.conferirVersao();
        const tx = new Transacao(this);
        const resultado = await this.atual.run(tx, () => fn(tx));
        await this.gravar(tx.copias);
        return resultado;
      } finally {
        await soltar();
      }
    };
    const vez = this.fila.then(executar, executar);
    this.fila = vez.catch(() => {});
    return vez;
  }

  // Zera todas as coleções da pasta (e as já lidas), menos as citadas.
  async esvaziar(exceto: string[] = []): Promise<void> {
    await this.transacao(async (tx) => {
      await mkdir(this.pasta, { recursive: true });
      const arquivos = (await readdir(this.pasta)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
      for (const nome of new Set([...arquivos, ...this.cache.keys()]))
        if (!exceto.includes(nome)) (tx as Transacao).copias.set(nome, []);
    });
  }

  // Lança se não dá para escrever e ler na pasta.
  async verificar(): Promise<void> {
    await mkdir(this.pasta, { recursive: true });
    const prova = path.join(this.pasta, ".saude");
    const valor = randomUUID();
    await writeFile(prova, valor);
    if ((await readFile(prova, "utf8")) !== valor) throw new Error("A pasta de dados não guardou o que foi escrito.");
    await unlink(prova);
  }

  // Lista confirmada da coleção (sem cópia: quem chama não pode alterar).
  async carregar<T>(def: DefColecao<T>): Promise<Lista> {
    const pronta = this.cache.get(def.nome);
    if (pronta) return pronta;
    let lista: Lista = [];
    try {
      lista = JSON.parse(await readFile(this.arquivo(def.nome), "utf8"));
    } catch (e) {
      if (codigo(e) !== "ENOENT") throw e;
    }
    for (const d of lista)
      for (const campo of def.datas as string[]) if (d[campo] != null) d[campo] = new Date(d[campo] as string);
    // Outra leitura pode ter carregado enquanto esta esperava o disco: fica a primeira.
    if (!this.cache.has(def.nome)) this.cache.set(def.nome, lista);
    return this.cache.get(def.nome)!;
  }

  private arquivo(nome: string) {
    return path.join(this.pasta, `${nome}.json`);
  }

  private async conferirVersao() {
    let versao = "";
    try {
      versao = await readFile(path.join(this.pasta, ".versao"), "utf8");
    } catch (e) {
      if (codigo(e) !== "ENOENT") throw e;
    }
    if (versao !== this.versaoVista) {
      this.cache.clear();
      this.versaoVista = versao;
    }
  }

  // Trava entre processos: só quem criar o arquivo .trava grava. Devolve a função que solta.
  private async travar(): Promise<() => Promise<void>> {
    await mkdir(this.pasta, { recursive: true });
    const trava = path.join(this.pasta, ".trava");
    for (;;) {
      try {
        await (await open(trava, "wx")).close();
        return () => unlink(trava).catch(() => {});
      } catch (e) {
        if (codigo(e) !== "EEXIST") throw e;
        const info = await stat(trava).catch(() => undefined);
        if (info && Date.now() - info.mtimeMs > TRAVA_ABANDONADA_MS) await unlink(trava).catch(() => {});
        else await esperar(20);
      }
    }
  }

  private async gravar(copias: Map<string, Lista>) {
    if (copias.size === 0) return;
    await mkdir(this.pasta, { recursive: true });
    for (const [nome, lista] of copias)
      await writeFile(`${this.arquivo(nome)}.tmp`, JSON.stringify(lista, null, 2));
    for (const nome of copias.keys()) await renomear(`${this.arquivo(nome)}.tmp`, this.arquivo(nome));
    const versao = randomUUID();
    const arquivoVersao = path.join(this.pasta, ".versao");
    await writeFile(`${arquivoVersao}.tmp`, versao);
    await renomear(`${arquivoVersao}.tmp`, arquivoVersao);
    for (const [nome, lista] of copias) this.cache.set(nome, lista);
    this.versaoVista = versao;
  }
}

// Uma transação em andamento: lê o que já mudou nela, e grava em cópias até o fim.
class Transacao implements Acesso {
  copias = new Map<string, Lista>();

  constructor(private readonly armazem: Armazem) {}

  colecao<T>(def: DefColecao<T>): Colecao<T> {
    const ler = async () => (this.copias.get(def.nome) ?? (await this.armazem.carregar(def))) as T[];
    const paraEscrever = async () => {
      if (!this.copias.has(def.nome)) {
        const confirmada = structuredClone(await this.armazem.carregar(def));
        if (!this.copias.has(def.nome)) this.copias.set(def.nome, confirmada);
      }
      return this.copias.get(def.nome) as T[];
    };
    return {
      listar: async (filtro) => structuredClone((await ler()).filter(casa(filtro))),
      buscar: async (filtro) => structuredClone((await ler()).find(casa(filtro))),
      inserir: async (entrada) => {
        const lista = await paraEscrever();
        const doc = { ...def.padroes(), ...semIndefinidos(entrada) } as T;
        const comId = doc as { id?: string };
        if (def.chave.length === 1 && def.chave[0] === "id" && !comId.id) comId.id = randomUUID();
        if (lista.some((d) => mesmaChave(def, d, doc))) throw new ErroUnico(`${def.nome}_pkey`);
        conferirUnicos(def, lista, doc);
        lista.push(doc);
        return structuredClone(doc);
      },
      atualizar: async (filtro, mudancas) => {
        const lista = await paraEscrever();
        const limpas = semIndefinidos(mudancas);
        const atualizados: T[] = [];
        // Monta a lista nova antes de trocar: se uma restrição falhar, nada muda.
        const nova = lista.map((d) => {
          if (!casa(filtro)(d)) return d;
          const novo = { ...d, ...limpas };
          atualizados.push(novo);
          return novo;
        });
        for (const novo of atualizados) conferirUnicos(def, nova, novo);
        lista.splice(0, lista.length, ...nova);
        return structuredClone(atualizados);
      },
      remover: async (filtro) => {
        const lista = await paraEscrever();
        const removidos = lista.filter(casa(filtro));
        const ficam = lista.filter((d) => !casa(filtro)(d));
        lista.splice(0, lista.length, ...ficam);
        return structuredClone(removidos);
      },
    };
  }

  // Transação interna (ponto de salvamento): se falhar, desfaz só o que ela mudou.
  async transacao<R>(fn: (tx: Acesso) => Promise<R>): Promise<R> {
    const antes = new Map([...this.copias].map(([nome, lista]) => [nome, structuredClone(lista)]));
    try {
      return await fn(this);
    } catch (e) {
      this.copias = antes;
      throw e;
    }
  }
}
