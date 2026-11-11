// O que é: testes dos números do dashboard.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { fazerCheckin } from "@/modules/hospedagens/service";
import { marcarSujo } from "@/modules/quartos/service";
import { dadosDashboard } from "@/modules/relatorios/dashboard";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "@testes/apoio/fabricas";

const hoje = hojeBrasil();
const fin = atorCom("dashboard.ver", "relatorios.financeiros");

beforeEach(limparBanco);

// Cinco quartos: um ocupado, um em limpeza, um com chegada hoje e dois livres.
async function hotelDoDia() {
  const categoria = await novaCategoria({ valorBase: 20000 });
  const [ocupado, sujo, reservado] = await Promise.all([1, 2, 3].map(() => novoQuarto({ categoriaId: categoria.id })));
  await novoQuarto({ categoriaId: categoria.id });
  await novoQuarto({ categoriaId: categoria.id });
  const hospedado = await novaReserva({
    quartoId: ocupado.id,
    entrada: hoje,
    saida: adicionarDias(hoje, 1),
    titular: { nome: "Bruno Hospedado" },
  });
  await fazerCheckin(atorCom("hospedagens.checkin"), { reservaId: hospedado.id, acompanhantes: [] });
  await marcarSujo(atorCom("quartos.alterar_limpeza"), sujo.id);
  const chegando = await novaReserva({
    quartoId: reservado.id,
    entrada: hoje,
    saida: adicionarDias(hoje, 2),
    titular: { nome: "Carla Chega Hoje" },
  });
  await novoPagamento({ reservaId: hospedado.id, valor: 10000 });
  await novoPagamento({ reservaId: chegando.id, forma: "cartao_credito", valor: 9000, parcelas: 3 });
  return { hospedado, chegando };
}

describe("dadosDashboard", () => {
  it("mostra o dia: chegadas, saídas, status dos quartos, limpezas e ocupação", async () => {
    const { chegando } = await hotelDoDia();
    const d = await dadosDashboard(fin, hoje);
    expect(d.quartosPorStatus).toEqual({ ocupado: 1, manutencao: 0, limpeza: 1, reservado: 1, disponivel: 2 });
    expect(d.limpezasPendentes).toBe(1);
    expect(d.chegadas).toEqual([expect.objectContaining({ reservaId: chegando.id, hospede: "Carla Chega Hoje" })]);
    expect(d.saidas).toEqual([]);
    expect(d.saidasAtrasadas).toEqual([]);
    expect(d.ocupacaoHoje).toBeCloseTo(2 / 5);
  });

  it("os números financeiros só vêm com relatórios financeiros", async () => {
    await hotelDoDia();
    expect(await dadosDashboard(fin, hoje)).toMatchObject({
      receitaDia: 19000,
      receitaMes: 19000,
      saldosEmAberto: 10000,
      parcelasPrevistas: 3000,
    });
    const semFin = await dadosDashboard(atorCom("dashboard.ver"), hoje);
    expect(semFin.receitaDia).toBeUndefined();
    expect(semFin.saldosEmAberto).toBeUndefined();
  });

  it("saída do dia aparece em saídas e, no dia seguinte, como atrasada", async () => {
    const { hospedado } = await hotelDoDia();
    const amanha = adicionarDias(hoje, 1);
    expect((await dadosDashboard(fin, amanha)).saidas).toEqual([
      expect.objectContaining({ reservaId: hospedado.id, hospede: "Bruno Hospedado" }),
    ]);
    const d = await dadosDashboard(fin, adicionarDias(amanha, 1));
    expect(d.saidasAtrasadas).toEqual([expect.objectContaining({ reservaId: hospedado.id, saida: amanha })]);
  });

  it("hotel vazio dá zero, nunca NaN", async () => {
    expect(await dadosDashboard(fin, hoje)).toMatchObject({ ocupacaoHoje: 0, limpezasPendentes: 0, receitaDia: 0 });
  });

  it("exige ver o dashboard", async () => {
    await expect(dadosDashboard(atorCom(), hoje)).rejects.toBeInstanceOf(ErroPermissao);
  });
});
