// O que é: exportação e anonimização de hóspedes (LGPD) e a lista de quem passou do prazo de guarda.
// Onde é usado: ficha do hóspede e a tela /admin/lgpd. Orquestra hospedes, reservas, hospedagens, cobranca e qrcode.

import { db } from "@/lib/db";
import { hojeBrasil, type DataISO } from "@/lib/datas";
import { ErroNegocio } from "@/lib/erros";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { anonimizarComprovantes } from "@/modules/cobranca/comprovantes";
import { lancamentosDaConta, pagamentosDaConta, resumoDaConta } from "@/modules/cobranca/service";
import { acompanhantesDasReservas, anonimizarAcompanhantes } from "@/modules/hospedagens/service";
import { apagarDadosPessoais, hospedesNaoAnonimizados, travarHospede } from "@/modules/hospedes/service";
import { obterHotel } from "@/modules/hotel/service";
import { desativarLinks } from "@/modules/qrcode/service";
import type { SituacaoReserva } from "@/modules/reservas/rules";
import { limparObservacoes, reservasDoTitular, ultimaSaidaPorTitular } from "@/modules/reservas/service";

// Reservas que ainda vão acontecer ou estão acontecendo: o cadastro ainda é necessário.
const EM_ANDAMENTO: SituacaoReserva[] = ["pendente", "confirmada", "em_hospedagem"];

// Tudo o que o hotel guarda do hóspede, com documento completo. Fica na auditoria.
export async function exportarHospede(ator: Ator, id: string) {
  exigirPermissao(ator, "hospedes.anonimizar");
  return db.transaction(async (tx) => {
    const hospede = await travarHospede(tx, id);
    const lista = await reservasDoTitular(tx, id);
    const acompanhantes = await acompanhantesDasReservas(
      tx,
      lista.map((r) => r.id),
    );
    const reservas = await Promise.all(
      lista.map(async (r) => ({
        id: r.id,
        entrada: r.entrada,
        saida: r.saida,
        situacao: r.situacao,
        numeroHospedes: r.numeroHospedes,
        observacoes: r.observacoes,
        motivoEncerramento: r.motivoEncerramento,
        acompanhantes: acompanhantes
          .filter((a) => a.reservaId === r.id)
          .map((a) => ({ nome: a.nome, documento: a.documento, nascimento: a.nascimento })),
        conta: await resumoDaConta(tx, r.id),
        lancamentos: (await lancamentosDaConta(tx, r.id)).map((x) => ({
          tipo: x.tipo,
          descricao: x.descricao,
          valor: x.valor,
          em: x.criadoEm,
        })),
        pagamentos: (await pagamentosDaConta(tx, r.id)).map((x) => ({
          forma: x.forma,
          valor: x.valor,
          parcelas: x.parcelas,
          autorizacao: x.autorizacao,
          motivo: x.motivo,
          em: x.criadoEm,
        })),
      })),
    );
    await registrarAuditoria(tx, { ator, acao: "hospede.exportado", entidade: "hospede", entidadeId: id });
    return { exportadoEm: new Date().toISOString(), hospede, reservas };
  });
}

// Apaga os dados pessoais do hóspede, dos acompanhantes, das observações e dos comprovantes, e revoga os links.
// Os valores ficam, então relatórios e fechamentos continuam batendo.
export async function anonimizarHospede(ator: Ator, id: string): Promise<void> {
  exigirPermissao(ator, "hospedes.anonimizar");
  await db.transaction(async (tx) => {
    const hospede = await travarHospede(tx, id);
    if (hospede.anonimizadoEm) throw new ErroNegocio("JA_ANONIMIZADO", "Este hóspede já foi anonimizado.");
    const lista = await reservasDoTitular(tx, id);
    if (lista.some((r) => EM_ANDAMENTO.includes(r.situacao)))
      throw new ErroNegocio(
        "HOSPEDAGEM_ATIVA",
        "O hóspede tem reserva ou hospedagem em andamento. Conclua ou cancele antes de anonimizar.",
      );
    for (const r of lista)
      if ((await resumoDaConta(tx, r.id)).saldo !== 0)
        throw new ErroNegocio(
          "SALDO_EM_ABERTO",
          "Uma das contas do hóspede tem saldo em aberto. Acerte o valor antes de anonimizar.",
        );
    const ids = lista.map((r) => r.id);
    await apagarDadosPessoais(tx, id);
    await anonimizarAcompanhantes(tx, ids);
    await limparObservacoes(tx, id);
    await anonimizarComprovantes(tx, ids);
    await desativarLinks(tx, ids);
    await registrarAuditoria(tx, { ator, acao: "hospede.anonimizado", entidade: "hospede", entidadeId: id });
  });
}

// Hóspedes cuja última saída (ou o cadastro, se nunca reservou) passou do prazo de guarda.
// A lista só sugere: a anonimização é sempre confirmada por uma pessoa.
export async function listarElegiveisAnonimizacao(ator: Ator, hoje: DataISO = hojeBrasil()) {
  exigirPermissao(ator, "hospedes.anonimizar");
  const { prazoGuardaAnos } = await obterHotel(db);
  // Datas 'AAAA-MM-DD' comparam como texto; 29/02 vira 29/02 de um ano comum e ainda ordena certo.
  const limite = `${Number(hoje.slice(0, 4)) - prazoGuardaAnos}${hoje.slice(4)}`;
  // shortcut: junta as duas listas na memória; com dezenas de milhares de hóspedes, fazer em uma consulta só.
  const [pessoas, saidas] = await Promise.all([hospedesNaoAnonimizados(db), ultimaSaidaPorTitular(db)]);
  const porTitular = new Map(saidas.map((s) => [s.titularId, s]));
  return pessoas
    .map((p) => {
      const s = porTitular.get(p.id);
      return { id: p.id, nome: p.nome, ultimaSaida: s?.saida ?? null, desde: s?.saida ?? hojeBrasil(p.criadoEm), emAndamento: s?.emAndamento ?? false };
    })
    .filter((p) => !p.emAndamento && p.desde <= limite)
    .map(({ id, nome, ultimaSaida }) => ({ id, nome, ultimaSaida }))
    .sort((x, y) => (x.ultimaSaida ?? "").localeCompare(y.ultimaSaida ?? ""));
}
