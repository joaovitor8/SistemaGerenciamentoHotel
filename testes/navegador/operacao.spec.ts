// O que é: testes da operação diária em um navegador real: mapa, reservas, check-in e check-out.
// Onde é usado: "npm run test:e2e".

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import { adicionarDias, formatarData, hojeBrasil } from "../../src/lib/datas";
import { marcarEmLimpeza } from "../../src/modules/quartos/service";
import { alertaDoFormulario, entrarComo, semRolagemHorizontal } from "./ajuda";
import { cpfValido, novaReserva, novoHospede, novoQuarto } from "../apoio/fabricas";

const hoje = hojeBrasil();

function numeroUnico() {
  return `Q${randomUUID().slice(0, 5)}`;
}

async function escolherHospede(page: Page, nome: string) {
  await page.getByLabel("Buscar hóspede").fill(nome);
  await page.getByRole("button", { name: `Selecionar ${nome}` }).click();
  await expect(page.getByText(`Hóspede: ${nome}`)).toBeVisible();
}

test("cria reserva pelo mapa, faz check-in e check-out", async ({ page }) => {
  const numero = numeroUnico();
  const quarto = await novoQuarto({ numero });
  const nome = `Hóspede ${randomUUID().slice(0, 6)}`;
  await novoHospede({ nome, cpf: cpfValido() });
  await entrarComo(page, "Administrador");

  await page.goto("/mapa");
  await page.getByRole("link", { name: `Reservar quarto ${numero} em ${formatarData(hoje)}` }).click();
  await expect(page).toHaveURL(new RegExp(`/reservas/nova\\?quarto=${quarto.id}`));
  await escolherHospede(page, nome);
  await page.getByRole("button", { name: "Criar reserva" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText(nome);
  await expect(page.getByText("Confirmada", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  await expect(page.getByText("Em hospedagem", { exact: true })).toBeVisible();

  await page.goto("/quartos");
  await expect(page.getByRole("article", { name: `Quarto ${numero}` })).toContainText("Ocupado");

  await page.goto("/mapa");
  await page.getByRole("link", { name: new RegExp(nome) }).first().click();
  await page.getByRole("button", { name: "Fazer check-out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Fazer check-out" }).click();
  await expect(page.getByText("Concluída", { exact: true })).toBeVisible();

  await page.goto("/quartos");
  await expect(page.getByRole("article", { name: `Quarto ${numero}` })).toContainText("Em limpeza");
});

test("conflito mostra a mensagem com quarto, datas e link", async ({ page }) => {
  const numero = numeroUnico();
  const quarto = await novoQuarto({ numero });
  const existente = await novaReserva({ quartoId: quarto.id, entrada: hoje, saida: adicionarDias(hoje, 2) });
  const nome = `Outro ${randomUUID().slice(0, 6)}`;
  await novoHospede({ nome });
  await entrarComo(page, "Administrador");
  await page.goto(`/reservas/nova?quarto=${quarto.id}&entrada=${adicionarDias(hoje, 1)}`);
  await escolherHospede(page, nome);
  await page.getByRole("button", { name: "Criar reserva" }).click();
  await expect(alertaDoFormulario(page)).toContainText(`Quarto ${numero} já reservado`);
  await expect(alertaDoFormulario(page).getByRole("link")).toHaveAttribute("href", `/reservas/${existente.id}`);
});

test("hóspede sem documento: check-in pede o documento", async ({ page }) => {
  const semDoc = await novoHospede({ nome: `Sem doc ${randomUUID().slice(0, 4)}` });
  const r = await novaReserva({ titularId: semDoc.id, entrada: hoje, saida: adicionarDias(hoje, 1) });
  await entrarComo(page, "Recepção");
  await page.goto(`/reservas/${r.id}`);
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  await expect(alertaDoFormulario(page)).toContainText("Cadastre o CPF ou o passaporte");
  await expect(alertaDoFormulario(page).getByRole("link")).toHaveAttribute("href", `/hospedes/${semDoc.id}`);
});

test("governança libera quarto em limpeza pelo celular", async ({ page }) => {
  const numero = numeroUnico();
  const quarto = await novoQuarto({ numero });
  await marcarEmLimpeza(db, quarto.id);
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Governança");
  await page.goto("/quartos");
  const cartao = page.getByRole("article", { name: `Quarto ${numero}` });
  await expect(cartao).toContainText("Em limpeza");
  const botao = cartao.getByRole("button", { name: "Marcar como limpo" });
  expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await botao.click();
  await expect(cartao).toContainText("Disponível");
  await semRolagemHorizontal(page, 360);
});

test("mapa no celular: rolagem horizontal só na grade", async ({ page }) => {
  await novoQuarto({ numero: numeroUnico() });
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Recepção");
  await page.goto("/mapa");
  await expect(page.getByRole("heading", { name: "Mapa de reservas" })).toBeVisible();
  await semRolagemHorizontal(page, 360);
});

test("chegada sem reserva pela tela de quartos", async ({ page }) => {
  const numero = numeroUnico();
  await novoQuarto({ numero });
  const nome = `Walk-in ${randomUUID().slice(0, 6)}`;
  await novoHospede({ nome, cpf: cpfValido() });
  await entrarComo(page, "Recepção");
  await page.goto("/quartos");
  await page.getByRole("article", { name: `Quarto ${numero}` }).getByRole("link", { name: "Chegada sem reserva" }).click();
  await escolherHospede(page, nome);
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(nome);
  await expect(page.getByText("Em hospedagem", { exact: true })).toBeVisible();
});

test("não desativa quarto com reserva pela frente", async ({ page }) => {
  const numero = numeroUnico();
  const quarto = await novoQuarto({ numero });
  const r = await novaReserva({ quartoId: quarto.id });
  await entrarComo(page, "Administrador");
  await page.goto("/admin/quartos");
  const linha = page.getByRole("row").filter({ hasText: numero });
  await linha.getByRole("button", { name: "Editar" }).click();
  await page.getByLabel("Quarto ativo").uncheck();
  await page.getByRole("button", { name: "Salvar quarto" }).click();
  await expect(alertaDoFormulario(page)).toContainText(`O quarto ${numero} tem 1 reserva(s)`);
  await expect(alertaDoFormulario(page).getByRole("link")).toHaveAttribute("href", `/reservas/${r.id}`);
});

test("check-out no dia da entrada avisa e oferece manter as noites", async ({ page }) => {
  const r = await novaReserva({ entrada: hoje, saida: adicionarDias(hoje, 3) });
  await entrarComo(page, "Administrador");
  await page.goto(`/reservas/${r.id}`);
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  await expect(page.getByText("Em hospedagem", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Manter na conta as noites não usadas")).toBeVisible();
  await page.getByRole("button", { name: "Fazer check-out" }).click();
  await expect(page.getByRole("dialog")).toContainText("noites não usadas saem da conta");
});

test("manutenção futura aparece no cartão e pode ser cancelada", async ({ page }) => {
  const numero = numeroUnico();
  const quarto = await novoQuarto({ numero });
  const { criarBloqueio } = await import("../../src/modules/reservas/service");
  const { atorCom } = await import("../apoio/fabricas");
  await criarBloqueio(atorCom("quartos.bloquear"), {
    quartoId: quarto.id,
    inicio: adicionarDias(hoje, 5),
    fim: adicionarDias(hoje, 6),
    motivo: "Pintura",
  });
  await entrarComo(page, "Gerente");
  await page.goto("/quartos");
  const cartao = page.getByRole("article", { name: `Quarto ${numero}` });
  await expect(cartao).toContainText(`Manutenção de ${formatarData(adicionarDias(hoje, 5))}`);
  await cartao.getByRole("button", { name: "Cancelar manutenção" }).click();
  await expect(cartao).not.toContainText("Manutenção de");
});
