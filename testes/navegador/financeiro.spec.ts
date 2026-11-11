// O que é: testes do financeiro em um navegador real: conta, pagamentos, caixa e parcelas.
// Onde é usado: "npm run test:e2e".

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { db } from "../../src/lib/db";
import { adicionarDias, hojeBrasil } from "../../src/lib/datas";
import { formatarBRL } from "../../src/lib/dinheiro";
import { abrirTurno, turnoAberto } from "../../src/modules/caixa/service";
import { fazerCheckin } from "../../src/modules/hospedagens/service";
import { alertaDoFormulario, entrarComo, semRolagemHorizontal } from "./ajuda";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "../apoio/fabricas";

const hoje = hojeBrasil();

// Abre o caixa se ninguém abriu, para pagamentos em dinheiro.
async function garantirCaixaAberto() {
  if (!(await turnoAberto(db))) await abrirTurno(atorCom("caixa.operar"), { valorInicial: 100000 });
}

// Reserva de uma noite de R$ 300,00 com o hóspede já no quarto.
async function hospedadoDe300(nome = `Conta ${randomUUID().slice(0, 5)}`) {
  const categoria = await novaCategoria({ valorBase: 30000 });
  const quarto = await novoQuarto({ categoriaId: categoria.id });
  const r = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: adicionarDias(hoje, 1), titular: { nome } });
  await fazerCheckin(atorCom("hospedagens.checkin"), { reservaId: r.id, acompanhantes: [] });
  return r;
}

test("ciclo da conta: extra, pagamento misto, check-out e comprovante", async ({ page }) => {
  await garantirCaixaAberto();
  const r = await hospedadoDe300();
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  const conta = page.getByRole("region", { name: "Conta" });
  await expect(conta).toContainText(`Saldo${formatarBRL(30000)}`.replace(/\s/g, " "));

  await conta.getByLabel("Descrição do extra").fill("Frigobar");
  await conta.getByLabel("Valor do extra").fill("15,00");
  await conta.getByRole("button", { name: "Lançar extra" }).click();
  await expect(conta.getByText("Frigobar")).toBeVisible();

  await conta.getByLabel("Forma de pagamento").selectOption({ label: "PIX" });
  await conta.getByLabel("Valor do pagamento").fill("100,00");
  await conta.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(conta.getByRole("cell", { name: /^PIX/ })).toBeVisible();

  await page.getByRole("button", { name: "Fazer check-out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fazer check-out" }).click();
  await expect(alertaDoFormulario(page)).toContainText("em aberto");

  await conta.getByLabel("Forma de pagamento").selectOption({ label: "Dinheiro" });
  await expect(conta.getByLabel("Valor do pagamento")).toHaveValue(formatarBRL(21500));
  await conta.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(conta).toContainText(`Saldo${formatarBRL(0)}`.replace(/\s/g, " "));

  await page.getByRole("button", { name: "Fazer check-out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fazer check-out" }).click();
  await expect(page.getByText("Concluída", { exact: true })).toBeVisible();

  await conta.getByRole("button", { name: "Emitir extrato" }).click();
  const link = conta.getByRole("link", { name: /Extrato nº/ });
  const resposta = await page.request.get((await link.getAttribute("href"))!);
  expect(resposta.headers()["content-type"]).toBe("application/pdf");
  expect((await resposta.body()).subarray(0, 4).toString()).toBe("%PDF");
});

test("duplo clique em Registrar pagamento lança uma vez", async ({ page }) => {
  const r = await hospedadoDe300();
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  const conta = page.getByRole("region", { name: "Conta" });
  await conta.getByLabel("Forma de pagamento").selectOption({ label: "PIX" });
  await conta.getByLabel("Valor do pagamento").fill("50,00");
  await conta.getByRole("button", { name: "Registrar pagamento" }).dblclick();
  await expect(conta.getByRole("cell", { name: /^PIX/ })).toHaveCount(1);
  await page.reload();
  await expect(conta.getByRole("cell", { name: /^PIX/ })).toHaveCount(1);
});

test("duplo clique em Lançar extra lança uma vez", async ({ page }) => {
  const r = await hospedadoDe300();
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  const conta = page.getByRole("region", { name: "Conta" });
  await conta.getByLabel("Descrição do extra").fill("Frigobar");
  await conta.getByLabel("Valor do extra").fill("15,00");
  await conta.getByRole("button", { name: "Lançar extra" }).dblclick();
  await expect(conta.getByRole("cell", { name: "Frigobar" })).toHaveCount(1);
  await page.reload();
  await expect(conta.getByRole("cell", { name: "Frigobar" })).toHaveCount(1);
});

test("calcula o troco em dinheiro e registra só o valor da conta", async ({ page }) => {
  await garantirCaixaAberto();
  const r = await hospedadoDe300();
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  const conta = page.getByRole("region", { name: "Conta" });
  await conta.getByLabel("Forma de pagamento").selectOption({ label: "Dinheiro" });
  await conta.getByLabel("Valor do pagamento").fill("80,00");
  await conta.getByLabel("Recebido do hóspede").fill("100,00");
  await expect(conta).toContainText(`Troco: ${formatarBRL(2000)}`.replace(/\s/g, " "));
  await conta.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(conta.getByRole("row").filter({ hasText: "Dinheiro" })).toContainText(formatarBRL(8000).replace(/\s/g, " "));
});

test("crédito em 3x aparece nas parcelas e a baixa em lote zera as pendentes", async ({ page }) => {
  const nome = `Parcelado ${randomUUID().slice(0, 5)}`;
  const r = await hospedadoDe300(nome);
  await entrarComo(page, "Gerente");
  await page.goto(`/reservas/${r.id}`);
  const conta = page.getByRole("region", { name: "Conta" });
  await conta.getByLabel("Forma de pagamento").selectOption({ label: "Cartão de crédito" });
  await conta.getByLabel("Parcelas").fill("3");
  await conta.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(conta.getByRole("cell", { name: /Cartão de crédito em 3x/ })).toBeVisible();

  await page.goto("/financeiro/parcelas");
  const linhas = page.getByRole("row").filter({ hasText: nome });
  await expect(linhas).toHaveCount(3);
  for (let i = 0; i < 3; i++) await linhas.nth(i).getByRole("checkbox").check();
  await page.getByRole("button", { name: "Dar baixa nas selecionadas" }).click();
  await expect(page.getByRole("row").filter({ hasText: nome })).toHaveCount(0);
});

test("abre o caixa, faz sangria e fecha com diferença", async ({ page }) => {
  await entrarComo(page, "Gerente");
  await page.goto("/financeiro/caixa");
  const fechar = page.getByRole("button", { name: "Fechar caixa" });
  if (await fechar.count()) {
    await page.getByLabel("Valor contado").fill("0,00");
    await fechar.click();
    await page.getByRole("dialog").getByRole("button", { name: "Fechar caixa" }).click();
    await expect(page.getByRole("button", { name: "Abrir caixa" })).toBeVisible();
  }
  await page.getByLabel("Valor inicial").fill("200,00");
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await page.getByLabel("Valor da sangria").fill("50,00");
  await page.getByLabel("Motivo da sangria").fill("Cofre");
  await page.getByRole("button", { name: "Registrar sangria" }).click();
  await expect(page.getByText(`Esperado na gaveta: ${formatarBRL(15000)}`.replace(/\s/g, " "))).toBeVisible();
  await page.getByLabel("Valor contado").fill("140,00");
  await page.getByRole("button", { name: "Fechar caixa" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fechar caixa" }).click();
  await expect(page.getByRole("status")).toContainText(`Diferença de ${formatarBRL(-1000)}`.replace(/\s/g, " "));
});

test("recepção não vê estorno; gerente estorna com motivo", async ({ browser }) => {
  const r = await novaReserva();
  await novoPagamento({ reservaId: r.id, valor: 5000 });
  const recepcao = await browser.newPage();
  await entrarComo(recepcao, "Recepção");
  await recepcao.goto(`/reservas/${r.id}`);
  await expect(recepcao.getByRole("button", { name: "Estornar" })).toHaveCount(0);
  await recepcao.close();

  const gerente = await browser.newPage();
  await entrarComo(gerente, "Gerente");
  await gerente.goto(`/reservas/${r.id}`);
  const conta = gerente.getByRole("region", { name: "Conta" });
  await conta.getByRole("button", { name: "Estornar" }).click();
  await conta.getByLabel("Motivo do estorno").fill("Cobrança em duplicidade");
  await conta.getByRole("button", { name: "Confirmar estorno" }).click();
  await gerente.getByRole("dialog").getByRole("button", { name: "Confirmar estorno" }).click();
  await expect(conta.getByRole("cell", { name: /^Estorno de pix/ })).toBeVisible();
});

test("formulário de pagamento utilizável em 360 px", async ({ page }) => {
  const r = await hospedadoDe300();
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  await expect(page.getByRole("region", { name: "Conta" }).getByRole("button", { name: "Registrar pagamento" })).toBeVisible();
  await semRolagemHorizontal(page, 360);
});
