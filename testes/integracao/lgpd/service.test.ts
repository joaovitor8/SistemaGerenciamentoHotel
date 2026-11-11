// O que é: testes da exportação e anonimização de hóspedes (LGPD).
// Onde é usado: "npm run test:int".

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { emitirComprovante } from "@/modules/cobranca/comprovantes";
import { comprovantes } from "@/modules/cobranca/schema";
import { lancarExtra } from "@/modules/cobranca/service";
import { hospedagemAcompanhantes } from "@/modules/hospedagens/schema";
import { fazerCheckin, fazerCheckout } from "@/modules/hospedagens/service";
import { criarHospede, obterHospede } from "@/modules/hospedes/service";
import { anonimizarHospede, exportarHospede, listarElegiveisAnonimizacao } from "@/modules/lgpd/service";
import { garantirLink, resolverLink } from "@/modules/qrcode/service";
import { relatorioMovimentacoes } from "@/modules/relatorios/service";
import { reservas } from "@/modules/reservas/schema";
import { cancelarReserva } from "@/modules/reservas/service";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoHospede, novoPagamento, novoQuarto } from "@testes/apoio/fabricas";

const a = atorCom("hospedes.anonimizar", "hospedes.ver");
const g = atorCom("relatorios.financeiros");
const hoje = hojeBrasil();
const periodo = { de: adicionarDias(hoje, -1), ate: adicionarDias(hoje, 1) };
const CPF = "52998224725";

beforeEach(limparBanco);

// Hóspede que ficou uma noite, com acompanhante, pagou tudo, recebeu extrato e saiu.
async function hospedeQueJaSaiu() {
  const h = await novoHospede({ nome: "Rita de Cássia Moura", cpf: CPF, telefone: "11977776666", endereco: "Rua das Flores, 9" });
  const categoria = await novaCategoria({ valorBase: 20000 });
  const r = await novaReserva({
    titularId: h.id,
    quartoId: (await novoQuarto({ categoriaId: categoria.id })).id,
    entrada: hoje,
    saida: adicionarDias(hoje, 1),
  });
  await db.update(reservas).set({ observacoes: "Alérgica a camarão" }).where(eq(reservas.id, r.id));
  // Texto livre do encerramento também pode citar o hóspede.
  const extra = await novaReserva({ titularId: h.id });
  await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: extra.id, motivo: "Rita ligou desistindo" });
  const hospedagem = await fazerCheckin(atorCom("hospedagens.checkin"), {
    reservaId: r.id,
    acompanhantes: [{ nome: "Paulo Moura", documento: "MG123", nascimento: "1990-01-01" }],
  });
  await novoPagamento({ reservaId: r.id, valor: 20000 });
  const extrato = await emitirComprovante(atorCom("comprovantes.emitir"), { tipo: "extrato_fechamento", reservaId: r.id });
  await fazerCheckout(atorCom("hospedagens.checkout"), { hospedagemId: hospedagem.id });
  const { token } = await garantirLink(db, r.id);
  return { h, r, hospedagem, extrato, token };
}

describe("anonimizarHospede", () => {
  it("bloqueia quem está hospedado ou tem saldo em aberto", async () => {
    const hospedado = await novaReserva({ entrada: hoje, saida: adicionarDias(hoje, 1) });
    await fazerCheckin(atorCom("hospedagens.checkin"), { reservaId: hospedado.id, acompanhantes: [] });
    await expect(anonimizarHospede(a, hospedado.titularId)).rejects.toMatchObject({ codigo: "HOSPEDAGEM_ATIVA" });

    const devendo = await novaReserva();
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: devendo.id, motivo: "Desistiu" });
    await lancarExtra(atorCom("contas.lancar_extra"), { reservaId: devendo.id, descricao: "Multa", valor: 5000 });
    await expect(anonimizarHospede(a, devendo.titularId)).rejects.toMatchObject({ codigo: "SALDO_EM_ABERTO" });
  });

  it("bloqueia quem tem reserva ainda por vir", async () => {
    const futura = await novaReserva();
    await expect(anonimizarHospede(a, futura.titularId)).rejects.toMatchObject({ codigo: "HOSPEDAGEM_ATIVA" });
  });

  it("apaga os dados pessoais e mantém os totais financeiros", async () => {
    const { h, r, hospedagem, extrato, token } = await hospedeQueJaSaiu();
    const antes = await relatorioMovimentacoes(g, periodo);
    const resumoAntes = (extrato.dados as { resumo: unknown }).resumo;

    await anonimizarHospede(a, h.id);

    const depois = await obterHospede(a, h.id);
    expect(depois.nome).toBe("Hóspede anonimizado");
    expect(depois).toMatchObject({ cpf: null, passaporte: null, telefone: null, email: null, endereco: null, nascimento: null });
    expect(depois.anonimizadoEm).not.toBeNull();
    expect(await relatorioMovimentacoes(g, periodo)).toEqual(antes);
    expect(await resolverLink(token)).toBeNull();
    expect(
      await db.select().from(hospedagemAcompanhantes).where(eq(hospedagemAcompanhantes.hospedagemId, hospedagem.id)),
    ).toEqual([expect.objectContaining({ nome: "Acompanhante anonimizado", documento: null, nascimento: null })]);
    const [comprovante] = await db.select().from(comprovantes).where(eq(comprovantes.id, extrato.id));
    const dados = comprovante.dados as { hospede: { nome: string; documento: string | null }; resumo: unknown };
    expect(dados.hospede).toEqual({ nome: "Hóspede anonimizado", documento: null });
    expect(dados.resumo).toEqual(resumoAntes);
    expect(JSON.stringify(comprovante.dados)).not.toMatch(/Rita|Moura/);
    const [reserva] = await db.select().from(reservas).where(eq(reservas.id, r.id));
    expect(reserva.observacoes).toBeNull();
    expect(reserva.motivoEncerramento).toBeNull();
    const auditoria = await ultimaAuditoria();
    expect(auditoria).toMatchObject({ acao: "hospede.anonimizado", entidadeId: h.id });
    expect(JSON.stringify(auditoria)).not.toContain(CPF);
  });

  it("não anonimiza duas vezes e libera o CPF para um novo cadastro", async () => {
    const { h } = await hospedeQueJaSaiu();
    await anonimizarHospede(a, h.id);
    await expect(anonimizarHospede(a, h.id)).rejects.toMatchObject({ codigo: "JA_ANONIMIZADO" });
    await expect(
      criarHospede(atorCom("hospedes.editar"), { nome: "Novo", nacionalidade: "BR", cpf: CPF }),
    ).resolves.toBeDefined();
  });

  it("exige a permissão", async () => {
    const h = await novoHospede();
    await expect(anonimizarHospede(atorCom("hospedes.ver"), h.id)).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("exportarHospede", () => {
  it("traz o documento completo, as reservas e fica na auditoria", async () => {
    const { h, r } = await hospedeQueJaSaiu();
    const dados = await exportarHospede(a, h.id);
    expect(dados.hospede).toMatchObject({ cpf: CPF, nome: "Rita de Cássia Moura", telefone: "11977776666" });
    expect(dados.reservas).toHaveLength(2);
    expect(dados.reservas).toEqual(expect.arrayContaining([
      expect.objectContaining({ situacao: "cancelada", motivoEncerramento: "Rita ligou desistindo" }),
      expect.objectContaining({
        id: r.id,
        observacoes: "Alérgica a camarão",
        acompanhantes: [expect.objectContaining({ nome: "Paulo Moura" })],
        pagamentos: [expect.objectContaining({ forma: "pix", valor: 20000 })],
        lancamentos: [],
      }),
    ]));
    expect(await ultimaAuditoria()).toMatchObject({ acao: "hospede.exportado", entidadeId: h.id });
  });
});

describe("listarElegiveisAnonimizacao", () => {
  // Reserva cancelada com datas no passado, para simular quem saiu há tempo.
  async function saiuEm(saida: string) {
    const r = await novaReserva();
    await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: r.id, motivo: "x" });
    await db.update(reservas).set({ entrada: adicionarDias(saida, -1), saida }).where(eq(reservas.id, r.id));
    return { id: r.titularId };
  }

  it("lista quem saiu há mais que o prazo de guarda (5 anos), sem os já anonimizados", async () => {
    const saiu20261104 = await saiuEm("2026-11-04");
    const saiu20261120 = await saiuEm("2026-11-20");
    const jaAnonimizado = await saiuEm("2026-01-10");
    await anonimizarHospede(a, jaAnonimizado.id);
    const ids = (await listarElegiveisAnonimizacao(a, "2031-11-10")).map((e) => e.id);
    expect(ids).toContain(saiu20261104.id);
    expect(ids).not.toContain(saiu20261120.id);
    expect(ids).not.toContain(jaAnonimizado.id);
  });

  it("quem nunca reservou conta a partir do cadastro", async () => {
    const h = await novoHospede();
    expect((await listarElegiveisAnonimizacao(a, hoje)).map((e) => e.id)).not.toContain(h.id);
    expect((await listarElegiveisAnonimizacao(a, adicionarDias(hoje, 365 * 5 + 2))).map((e) => e.id)).toContain(h.id);
  });
});
