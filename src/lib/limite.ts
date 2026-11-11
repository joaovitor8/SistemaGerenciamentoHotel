// O que é: limite simples de requisições por chave (por exemplo, o IP), em janelas fixas.
// Onde é usado: página pública do hóspede, /r/[token].

// shortcut: contagem guardada na memória do processo; com mais de uma instância do app, mover para o banco.
const janelas = new Map<string, { inicio: number; total: number }>();

// Diz se a chave ainda pode fazer uma requisição agora. Conta a requisição quando deixa passar.
export function limitar(chave: string, max: number, janelaMs: number, agora: number = Date.now()): boolean {
  const atual = janelas.get(chave);
  if (!atual || agora - atual.inicio >= janelaMs) {
    if (janelas.size > 10_000) janelas.clear(); // evita crescer sem fim com IPs diferentes
    janelas.set(chave, { inicio: agora, total: 1 });
    return true;
  }
  if (atual.total >= max) return false;
  atual.total++;
  return true;
}
