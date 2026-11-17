// O que é: emissão dos comprovantes, com numeração sem buracos e dados guardados para a segunda via.
// Onde é usado: ações da conta da reserva e a rota /comprovantes/[id]/pdf.

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { ErroNaoEncontrado } from "@/lib/erros";
import { exigirPermissao, type Ator } from "@/modules/acesso/service";
import { hospedes } from "@/modules/hospedes/schema";
import { mascararDocumento } from "@/modules/hospedes/rules";
import { obterHotel } from "@/modules/hotel/service";
import { garantirLink, qrDataUrl, urlHospede } from "@/modules/qrcode/service";
import { quartos } from "@/modules/quartos/schema";
import { obterReservaInterna, travarReserva } from "@/modules/reservas/service";
import { montarConteudo, type DadosComprovante } from "./conteudo-comprovante";
import { comprovantes, contadores, contaLancamentos, pagamentos } from "./schema";
import { noitesDaConta, resumoDaConta } from "./service";

export type Comprovante = typeof comprovantes.$inferSelect;

// Próximo número. Corre na mesma transação da emissão, então uma falha não deixa buraco.
async function proximoNumero(tx: Db): Promise<number> {
  const [linha] = await tx
    .insert(contadores)
    .values({ nome: "comprovante", valor: 1 })
    .onConflictDoUpdate({ target: contadores.nome, set: { valor: sql`${contadores.valor} + 1` } })
    .returning({ valor: contadores.valor });
  return linha.valor;
}

// Emite o comprovante de um pagamento ou o extrato da conta, guardando tudo que será impresso.
export async function emitirComprovante(
  ator: Ator,
  entrada: { tipo: "pagamento" | "extrato_fechamento"; reservaId: string; pagamentoId?: string },
  tx: Db = db,
): Promise<Comprovante> {
  exigirPermissao(ator, "comprovantes.emitir");
  return tx.transaction(async (t) => {
    // Trava para a lista de pagamentos e o resumo saírem do mesmo momento da conta.
    await travarReserva(t, entrada.reservaId);
    const reserva = await obterReservaInterna(t, entrada.reservaId);
    let selecionados = await t
      .select()
      .from(pagamentos)
      .where(eq(pagamentos.reservaId, reserva.id))
      .orderBy(asc(pagamentos.criadoEm));
    if (entrada.tipo === "pagamento") {
      selecionados = selecionados.filter((p) => p.id === entrada.pagamentoId);
      if (selecionados.length === 0) throw new ErroNaoEncontrado("Pagamento");
    }
    const [hospede] = await t.select().from(hospedes).where(eq(hospedes.id, reserva.titularId));
    const [quarto] = await t.select({ numero: quartos.numero }).from(quartos).where(eq(quartos.id, reserva.quartoId));
    const hotel = await obterHotel(t);
    const numero = await proximoNumero(t);
    const documento = hospede.cpf ?? hospede.passaporte;
    const dados: DadosComprovante = {
      numero,
      tipo: entrada.tipo,
      emitidoEm: new Date().toISOString(),
      hotel: { nome: hotel.nome, documento: hotel.documento, endereco: hotel.endereco, telefone: hotel.telefone },
      hospede: { nome: hospede.nome, documento: documento && mascararDocumento(documento) },
      reserva: { quarto: quarto.numero, entrada: reserva.entrada, saida: reserva.saida },
      noites: entrada.tipo === "extrato_fechamento" ? await noitesDaConta(t, reserva.id) : [],
      lancamentos:
        entrada.tipo === "extrato_fechamento"
          ? (await t.select().from(contaLancamentos).where(eq(contaLancamentos.reservaId, reserva.id))).map(
              (l) => ({ tipo: l.tipo, descricao: l.descricao, valor: l.valor }),
            )
          : [],
      pagamentos: selecionados.map((p) => ({
        forma: p.forma,
        valor: p.valor,
        data: p.criadoEm.toISOString(),
        parcelas: p.parcelas,
      })),
      resumo: await resumoDaConta(t, reserva.id),
      linkHospede: urlHospede((await garantirLink(t, reserva.id)).token),
    };
    const [comprovante] = await t
      .insert(comprovantes)
      .values({
        numero,
        tipo: entrada.tipo,
        reservaId: reserva.id,
        pagamentoId: entrada.tipo === "pagamento" ? entrada.pagamentoId : null,
        dados,
        emitidoPor: ator.usuarioId,
      })
      .returning();
    return comprovante;
  });
}

// Gera o PDF a partir dos dados gravados. A partir da segunda impressão, sai marcado como 2ª via.
export async function baixarComprovante(
  ator: Ator,
  id: string,
): Promise<{ pdf: Buffer; nomeArquivo: string; segundaVia: boolean }> {
  exigirPermissao(ator, "comprovantes.emitir");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Comprovante");
  const [antes] = await db
    .update(comprovantes)
    .set({ impressoes: sql`${comprovantes.impressoes} + 1` })
    .where(and(eq(comprovantes.id, id)))
    .returning();
  if (!antes) throw new ErroNaoEncontrado("Comprovante");
  const segundaVia = antes.impressoes > 1;
  const conteudo = montarConteudo(antes.dados as DadosComprovante, segundaVia);
  // Carrega o gerador de PDF só aqui: é pesado e emitir o comprovante não precisa dele.
  const { renderizarComprovantePdf } = await import("./comprovante-pdf");
  const pdf = await renderizarComprovantePdf(conteudo, await qrDataUrl(conteudo.linkHospede));
  return { pdf, nomeArquivo: `comprovante-${antes.numero}.pdf`, segundaVia };
}

// Comprovantes já emitidos de uma reserva, do mais antigo para o mais novo.
export async function listarComprovantes(ator: Ator, reservaId: string) {
  exigirPermissao(ator, "comprovantes.emitir");
  return db
    .select({ id: comprovantes.id, numero: comprovantes.numero, tipo: comprovantes.tipo, emitidoEm: comprovantes.emitidoEm })
    .from(comprovantes)
    .where(eq(comprovantes.reservaId, reservaId))
    .orderBy(asc(comprovantes.numero));
}

// Troca o hóspede gravado nos comprovantes dessas reservas. Valores e números ficam. Usado pela LGPD.
export async function anonimizarComprovantes(tx: Db, reservaIds: string[]): Promise<void> {
  if (reservaIds.length === 0) return;
  await tx
    .update(comprovantes)
    .set({ dados: sql`jsonb_set(${comprovantes.dados}, '{hospede}', '{"nome": "Hóspede anonimizado", "documento": null}'::jsonb)` })
    .where(inArray(comprovantes.reservaId, reservaIds));
}
