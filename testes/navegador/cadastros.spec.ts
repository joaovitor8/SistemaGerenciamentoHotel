// O que é: testes das telas de cadastro em um navegador real.
// Onde é usado: "npm run test:e2e".

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { alertaDoFormulario, entrarComo, semRolagemHorizontal } from "./ajuda";
import { cpfValido, novaCategoria, novoHospede } from "../apoio/fabricas";

test("cadastra hóspede, encontra pela busca e vê o documento só ao pedir", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const cpf = cpfValido();
  const nome = `Joao Teste ${randomUUID().slice(0, 4)}`;
  await page.goto("/hospedes/novo");
  await page.getByLabel("Nome completo").fill(nome.replace("Joao", "João"));
  await page.getByLabel("CPF").fill(cpf);
  await page.getByRole("button", { name: "Salvar hóspede" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nome.replace("Joao", "João"));
  const mascarado = `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
  await expect(page.getByText(mascarado)).toBeVisible();
  await expect(page.getByText(cpf.slice(0, 3) + ".")).toHaveCount(0);
  await page.getByRole("button", { name: "Ver documento" }).click();
  await expect(page.getByText(`${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`)).toBeVisible();

  await page.goto("/hospedes");
  await page.getByLabel("Buscar hóspede").fill(nome.toLowerCase());
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("link", { name: nome.replace("Joao", "João") })).toBeVisible();
});

test("CPF duplicado mostra erro com link para o cadastro existente", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const cpf = cpfValido();
  const existente = await novoHospede({ nome: "Cadastro Antigo", cpf });
  await page.goto("/hospedes/novo");
  await page.getByLabel("Nome completo").fill("Cadastro Novo");
  await page.getByLabel("CPF").fill(cpf);
  await page.getByRole("button", { name: "Salvar hóspede" }).click();
  await expect(alertaDoFormulario(page)).toContainText("Já existe um hóspede com este CPF");
  await expect(alertaDoFormulario(page).getByRole("link")).toHaveAttribute("href", `/hospedes/${existente.id}`);
  await expect(page.getByLabel("Nome completo")).toHaveValue("Cadastro Novo");
});

test("quem não tem a permissão não vê o botão de documento", async ({ page }) => {
  const h = await novoHospede({ cpf: cpfValido() });
  await entrarComo(page, "Financeiro");
  await page.goto(`/hospedes/${h.id}`);
  await expect(page.getByText(h.cpf!)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver documento" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Salvar hóspede" })).toHaveCount(0);
});

test("cria categoria com valor em reais, quarto e temporada", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const sufixo = randomUUID().slice(0, 4);
  const categoria = `Luxo ${sufixo}`;

  await page.goto("/admin/categorias");
  await page.getByLabel("Nome").fill(categoria);
  await page.getByLabel("Capacidade").fill("3");
  await page.getByLabel("Diária base").fill("abc");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.getByText("Valor inválido")).toBeVisible();
  await page.getByLabel("Diária base").fill("R$ 350,00");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  const linhaCategoria = page.getByRole("row").filter({ hasText: categoria });
  await expect(linhaCategoria).toContainText("R$ 350,00");

  await page.goto("/admin/quartos");
  await page.getByLabel("Número").fill(`Q${sufixo}`);
  await page.getByLabel("Categoria").selectOption({ label: categoria });
  await page.getByRole("button", { name: "Criar quarto" }).click();
  await expect(page.getByRole("row").filter({ hasText: `Q${sufixo}` })).toContainText(categoria);

  await page.goto("/admin/tarifas");
  await page.getByLabel("Nome da temporada").fill(`Réveillon ${sufixo}`);
  await page.getByLabel("Início").fill(`2031-12-${20 + (parseInt(sufixo, 16) % 5)}`);
  await page.getByLabel("Fim").fill("2031-12-31");
  await page.getByLabel(`Diária ${categoria}`).fill("R$ 500,00");
  await page.getByRole("button", { name: "Criar temporada" }).click();
  await expect(page.getByRole("row").filter({ hasText: `Réveillon ${sufixo}` })).toContainText(
    `${categoria}: R$ 500,00`,
  );
});

test("recepção vê as tarifas mas não altera", async ({ page }) => {
  await novaCategoria({ nome: `Simples ${randomUUID().slice(0, 4)}` });
  await entrarComo(page, "Recepção");
  await page.goto("/admin/tarifas");
  await expect(page.getByRole("heading", { name: "Tarifas" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Criar temporada" })).toHaveCount(0);
});

test("formulário de hóspede utilizável em 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Recepção");
  await page.goto("/hospedes/novo");
  await expect(page.getByLabel("Nome completo")).toBeVisible();
  await semRolagemHorizontal(page, 360);
  await page.goto("/hospedes");
  await semRolagemHorizontal(page, 360);
});

test("diária inválida na temporada aparece no próprio campo", async ({ page }) => {
  const categoria = await novaCategoria({ nome: `Campo ${randomUUID().slice(0, 4)}` });
  await entrarComo(page, "Administrador");
  await page.goto("/admin/tarifas");
  await page.getByLabel("Nome da temporada").fill("Teste de valor");
  await page.getByLabel("Início").fill("2032-01-10");
  await page.getByLabel("Fim").fill("2032-01-12");
  await page.getByLabel(`Diária ${categoria.nome}`).fill("0,00");
  await page.getByRole("button", { name: "Criar temporada" }).click();
  await expect(page.getByLabel(`Diária ${categoria.nome}`)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Informe uma diária maior que zero.")).toBeVisible();
});
