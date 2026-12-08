// O que é: emissão dos comprovantes, com numeração sem buracos e dados guardados para a segunda via.
// Onde é usado: ações da conta da reserva e a rota /comprovantes/[id]/pdf.

import { z } from "zod";
import { db, type Db, type DocDe } from "@/lib/db";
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

export type Comprovante = DocDe<typeof comprovantes>;

// Próximo número. Corre na mesma transação da emissão, então uma falha não deixa buraco.
async function proximoNumero(tx: Db): Promise<number> {
  const atual = await tx.colecao(contadores).buscar((c) => c.nome === "comprovante");
  if (!atual) return (await tx.colecao(contadores).inserir({ nome: "comprovante", valor: 1 })).valor;
  const [linha] = await tx.colecao(contadores).atualizar((c) => c.nome === "comprovante", { valor: atual.valor + 1 });
  return linha.valor;
}

// Emite o comprovante de um pagamento ou o extrato da conta, guardando tudo que será impresso.
export async function emitirComprovante(
  ator: Ator,
  entrada: { tipo: "pagamento" | "extrato_fechamento"; reservaId: string; pagamentoId?: string },
  tx: Db = db,
): Promise<Comprovante> {
  exigirPermissao(ator, "comprovantes.emitir");
  return tx.transacao(async (t) => {
    // Trava para a lista de pagamentos e o resumo saírem do mesmo momento da conta.
    await travarReserva(t, entrada.reservaId);
    const reserva = await obterReservaInterna(t, entrada.reservaId);
    let selecionados = (await t.colecao(pagamentos).listar((p) => p.reservaId === reserva.id)).sort(
      (a, b) => a.criadoEm.getTime() - b.criadoEm.getTime(),
    );
    if (entrada.tipo === "pagamento") {
      selecionados = selecionados.filter((p) => p.id === entrada.pagamentoId);
      if (selecionados.length === 0) throw new ErroNaoEncontrado("Pagamento");
    }
    const hospede = (await t.colecao(hospedes).buscar(reserva.titularId))!;
    const quarto = (await t.colecao(quartos).buscar(reserva.quartoId))!;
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
          ? (await t.colecao(contaLancamentos).listar((l) => l.reservaId === reserva.id)).map(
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
    return t.colecao(comprovantes).inserir({
      numero,
      tipo: entrada.tipo,
      reservaId: reserva.id,
      pagamentoId: entrada.tipo === "pagamento" ? entrada.pagamentoId : null,
      dados,
      emitidoPor: ator.usuarioId,
    });
  });
}

// Gera o PDF a partir dos dados gravados. A partir da segunda impressão, sai marcado como 2ª via.
export async function baixarComprovante(
  ator: Ator,
  id: string,
): Promise<{ pdf: Buffer; nomeArquivo: string; segundaVia: boolean }> {
  exigirPermissao(ator, "comprovantes.emitir");
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Comprovante");
  // Conta esta impressão; `antes` já vem com o novo total.
  const antes = await db.transacao(async (tx) => {
    const atual = await tx.colecao(comprovantes).buscar(id);
    return atual && (await tx.colecao(comprovantes).atualizar(id, { impressoes: atual.impressoes + 1 }))[0];
  });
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
  return (await db.colecao(comprovantes).listar((c) => c.reservaId === reservaId))
    .sort((a, b) => a.numero - b.numero)
    .map(({ id, numero, tipo, emitidoEm }) => ({ id, numero, tipo, emitidoEm }));
}

// Troca o hóspede gravado nos comprovantes dessas reservas. Valores e números ficam. Usado pela LGPD.
export async function anonimizarComprovantes(tx: Db, reservaIds: string[]): Promise<void> {
  if (reservaIds.length === 0) return;
  const alvo = (c: { reservaId: string }) => reservaIds.includes(c.reservaId);
  for (const c of await tx.colecao(comprovantes).listar(alvo))
    await tx.colecao(comprovantes).atualizar(c.id, {
      dados: { ...(c.dados as object), hospede: { nome: "Hóspede anonimizado", documento: null } },
    });
}
