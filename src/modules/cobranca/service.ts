// O que é: a conta da reserva: resumo, extras e descontos.
// Onde é usado: página da reserva, hospedagens/service.ts (saldo no check-out) e comprovantes.

import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { VALOR_MAXIMO } from "@/lib/dinheiro";
import { ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { obterNoites, obterReservaInterna, travarReserva } from "@/modules/reservas/service";
import { calcularConta, type ResumoConta } from "./rules";
import { contaLancamentos, pagamentos } from "./schema";

const lancamento = z.object({
  reservaId: z.string(),
  descricao: z.string().trim().min(1, "Informe a descrição.").max(200, "Use até 200 caracteres."),
  valor: z
    .number("Informe o valor.")
    .int("Informe o valor em centavos.")
    .min(1, "Informe um valor maior que zero.")
    .max(VALOR_MAXIMO, "Informe um valor até R$ 1.000.000,00."),
});

// Noites cobradas. Reserva cancelada ou sem comparecimento não cobra diárias: a multa entra como extra.
export async function noitesDaConta(tx: Db, reservaId: string) {
  const { situacao } = await obterReservaInterna(tx, reservaId);
  return situacao === "cancelada" || situacao === "nao_compareceu" ? [] : obterNoites(tx, reservaId);
}

// Calcula total, pago e saldo da reserva a partir das noites, lançamentos e pagamentos.
export async function resumoDaConta(tx: Db, reservaId: string): Promise<ResumoConta> {
  const [noites, lancamentos, recebidos] = await Promise.all([
    noitesDaConta(tx, reservaId),
    tx.select().from(contaLancamentos).where(eq(contaLancamentos.reservaId, reservaId)),
    tx.select({ valor: pagamentos.valor }).from(pagamentos).where(eq(pagamentos.reservaId, reservaId)),
  ]);
  return calcularConta({ noites, lancamentos, pagamentos: recebidos });
}

// Extras e descontos da reserva, na ordem em que foram lançados. Também usado pela página do hóspede.
export function lancamentosDaConta(tx: Db, reservaId: string) {
  return tx
    .select()
    .from(contaLancamentos)
    .where(eq(contaLancamentos.reservaId, reservaId))
    .orderBy(asc(contaLancamentos.criadoEm));
}

// Pagamentos e estornos da reserva, na ordem em que foram feitos. Também usado pela exportação da LGPD.
export function pagamentosDaConta(tx: Db, reservaId: string) {
  return tx.select().from(pagamentos).where(eq(pagamentos.reservaId, reservaId)).orderBy(asc(pagamentos.criadoEm));
}

// A conta completa para a tela: resumo, lançamentos e pagamentos.
export async function obterConta(ator: Ator, reservaId: string) {
  exigirPermissao(ator, "contas.ver");
  await obterReservaInterna(db, reservaId);
  const [resumo, lancamentos, recebidos] = await Promise.all([
    resumoDaConta(db, reservaId),
    lancamentosDaConta(db, reservaId),
    pagamentosDaConta(db, reservaId),
  ]);
  return { ...resumo, lancamentos, pagamentos: recebidos };
}

// Lança um extra na conta (frigobar, serviço, multa de cancelamento).
export async function lancarExtra(
  ator: Ator,
  entrada: { reservaId: string; descricao: string; valor: number },
): Promise<void> {
  exigirPermissao(ator, "contas.lancar_extra");
  const dados = validar(lancamento, entrada);
  await db.transaction(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    await tx.insert(contaLancamentos).values({ ...dados, tipo: "extra", autorId: ator.usuarioId });
  });
}

// Concede um desconto. Não pode deixar o total negativo. Fica na auditoria.
export async function concederDesconto(
  ator: Ator,
  entrada: { reservaId: string; descricao: string; valor: number },
): Promise<void> {
  exigirPermissao(ator, "contas.conceder_desconto");
  const dados = validar(lancamento, entrada);
  await db.transaction(async (tx) => {
    await travarReserva(tx, dados.reservaId);
    if (dados.valor > (await resumoDaConta(tx, dados.reservaId)).total)
      throw new ErroNegocio("DESCONTO_MAIOR_QUE_TOTAL", "O desconto não pode ser maior que o total da conta.");
    await tx.insert(contaLancamentos).values({ ...dados, tipo: "desconto", autorId: ator.usuarioId });
    await registrarAuditoria(tx, {
      ator,
      acao: "conta.desconto",
      entidade: "reserva",
      entidadeId: dados.reservaId,
      depois: { descricao: dados.descricao, valor: dados.valor },
    });
  });
}
