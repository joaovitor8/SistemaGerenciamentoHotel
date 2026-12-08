// O que é: turnos do caixa físico: abertura, sangria, reforço e fechamento.
// Onde é usado: telas do caixa e cobranca (pagamentos e estornos em dinheiro).

import { z } from "zod";
import { db, ErroUnico, type Db, type DocDe } from "@/lib/db";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { ErroNaoEncontrado, ErroNegocio, ErroPermissao } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { saldoEsperado } from "./rules";
import { caixaMovimentos, caixaTurnos } from "./schema";

export const TURNOS_POR_PAGINA = 50;

export type Turno = DocDe<typeof caixaTurnos>;
type TipoMovimento = DocDe<typeof caixaMovimentos>["tipo"];

const valor = (minimo: number) =>
  z
    .number("Informe o valor.")
    .int("Informe o valor em centavos.")
    .min(minimo, minimo > 0 ? "Informe um valor maior que zero." : "O valor não pode ser negativo.")
    .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00.");
const motivo = z.string().trim().min(1, "Informe o motivo.").max(500, "Use até 500 caracteres.");

// Diz se o erro foi de valor repetido (aqui, a regra de um turno aberto por vez).
function ehUnicidade(erro: unknown): boolean {
  return erro instanceof ErroUnico;
}

// Turno aberto agora, ou null. Usado para vincular pagamentos ao turno.
export async function turnoAberto(tx: Db): Promise<Turno | null> {
  return (await tx.colecao(caixaTurnos).buscar((t) => t.fechadoEm === null)) ?? null;
}

// Abre o caixa com o dinheiro que já está na gaveta.
export async function abrirTurno(ator: Ator, entrada: { valorInicial: number }): Promise<Turno> {
  exigirPermissao(ator, "caixa.operar");
  const dados = validar(z.object({ valorInicial: valor(0) }), entrada);
  const jaAberto = () =>
    new ErroNegocio("TURNO_JA_ABERTO", "O caixa já está aberto. Feche o turno atual antes de abrir outro.");
  if (await turnoAberto(db)) throw jaAberto();
  try {
    return await db.colecao(caixaTurnos).inserir({ abertoPor: ator.usuarioId, valorInicial: dados.valorInicial });
  } catch (erro) {
    if (ehUnicidade(erro)) throw jaAberto();
    throw erro;
  }
}

// Turno aberto, lido dentro da transação de quem movimenta. Lança CAIXA_FECHADO se não houver.
async function travarTurnoAberto(tx: Db): Promise<Turno> {
  const turno = await turnoAberto(tx);
  if (!turno)
    throw new ErroNegocio("CAIXA_FECHADO", "O caixa está fechado. Abra um turno antes de movimentar dinheiro.");
  return turno;
}

// Soma do turno: valor inicial mais todos os movimentos.
async function calcularEsperado(tx: Db, turno: Turno): Promise<number> {
  const movimentos = await tx.colecao(caixaMovimentos).listar((m) => m.turnoId === turno.id);
  return saldoEsperado(turno.valorInicial, movimentos);
}

// Lança um movimento de dinheiro no turno aberto. Chamado por cobrança e despesas, na transação delas.
export async function registrarMovimento(
  tx: Db,
  m: { tipo: TipoMovimento; valor: number; motivo?: string; autorId: string },
): Promise<{ turnoId: string }> {
  // Confere o saldo e grava juntos, mesmo se quem chamou não abriu transação.
  return tx.transacao(async (t) => {
    const turno = await travarTurnoAberto(t);
    if (m.valor < 0 && (await calcularEsperado(t, turno)) + m.valor < 0)
      throw new ErroNegocio("SALDO_INSUFICIENTE", "Não há dinheiro suficiente no caixa para esta saída.");
    await t.colecao(caixaMovimentos).inserir({ ...m, turnoId: turno.id });
    return { turnoId: turno.id };
  });
}

// Retira dinheiro do caixa (por exemplo, para o cofre).
export async function registrarSangria(ator: Ator, entrada: { valor: number; motivo: string }): Promise<void> {
  exigirPermissao(ator, "caixa.operar");
  const dados = validar(z.object({ valor: valor(1), motivo }), entrada);
  await db.transacao((tx) =>
    registrarMovimento(tx, { tipo: "sangria", valor: -dados.valor, motivo: dados.motivo, autorId: ator.usuarioId }),
  );
}

// Coloca dinheiro no caixa (por exemplo, troco).
export async function registrarReforco(ator: Ator, entrada: { valor: number; motivo: string }): Promise<void> {
  exigirPermissao(ator, "caixa.operar");
  const dados = validar(z.object({ valor: valor(1), motivo }), entrada);
  await db.transacao((tx) =>
    registrarMovimento(tx, { tipo: "reforco", valor: dados.valor, motivo: dados.motivo, autorId: ator.usuarioId }),
  );
}

// Fecha o turno com o valor contado. Quem abriu fecha, ou quem pode fechar qualquer caixa.
export async function fecharTurno(
  ator: Ator,
  entrada: { turnoId: string; valorContado: number },
): Promise<{ esperado: number; contado: number; diferenca: number }> {
  exigirPermissao(ator, "caixa.operar");
  const dados = validar(z.object({ turnoId: z.uuid("Turno inválido."), valorContado: valor(0) }), entrada);
  return db.transacao(async (tx) => {
    const turno = await tx.colecao(caixaTurnos).buscar(dados.turnoId);
    if (!turno) throw new ErroNaoEncontrado("Turno");
    if (turno.fechadoEm) throw new ErroNegocio("TURNO_FECHADO", "Este turno já foi fechado.");
    if (turno.abertoPor !== ator.usuarioId && !ator.permissoes.has("caixa.fechar_qualquer"))
      throw new ErroPermissao("Só quem abriu o caixa pode fechar este turno.");
    const esperado = await calcularEsperado(tx, turno);
    const resultado = { esperado, contado: dados.valorContado, diferenca: dados.valorContado - esperado };
    await tx.colecao(caixaTurnos).atualizar(turno.id, {
      fechadoPor: ator.usuarioId,
      fechadoEm: new Date(),
      valorEsperado: resultado.esperado,
      valorContado: resultado.contado,
      diferenca: resultado.diferenca,
    });
    await registrarAuditoria(tx, {
      ator,
      acao: "caixa.fechamento",
      entidade: "caixa_turno",
      entidadeId: turno.id,
      depois: resultado,
    });
    return resultado;
  });
}

// Um turno com os movimentos e o saldo esperado até agora.
export async function obterTurno(ator: Ator, id: string) {
  exigirPermissao(ator, "caixa.ver");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Turno");
  const turno = await db.colecao(caixaTurnos).buscar(id);
  if (!turno) throw new ErroNaoEncontrado("Turno");
  // Em ordem de gravação (a lista já vem assim; o sort estável mantém empates nessa ordem).
  const movimentos = (await db.colecao(caixaMovimentos).listar((m) => m.turnoId === id)).sort(
    (a, b) => a.criadoEm.getTime() - b.criadoEm.getTime(),
  );
  return { ...turno, movimentos, esperado: saldoEsperado(turno.valorInicial, movimentos) };
}

// Lista os turnos, do mais recente para o mais antigo.
export async function listarTurnos(ator: Ator, filtro: { pagina: number }) {
  exigirPermissao(ator, "caixa.ver");
  const todos = (await db.colecao(caixaTurnos).listar())
    .reverse()
    .sort((a, b) => b.abertoEm.getTime() - a.abertoEm.getTime());
  const inicio = (Math.max(1, Math.floor(filtro.pagina)) - 1) * TURNOS_POR_PAGINA;
  return { itens: todos.slice(inicio, inicio + TURNOS_POR_PAGINA), total: todos.length };
}
