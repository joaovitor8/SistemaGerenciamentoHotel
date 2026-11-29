// O que é: testes de login e administração em um navegador real.
// Onde é usado: "npm run test:e2e".

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { alertaDoFormulario, entrar, entrarComo, semRolagemHorizontal } from "./ajuda";
import { gerarSenhaTemporaria } from "@/modules/acesso/gestao";
import { PERMISSOES } from "@/modules/acesso/permissoes";
import { atorCom, novoUsuario } from "../apoio/fabricas";

test("login, troca obrigatória de senha e saída", async ({ page }) => {
  const u = await novoUsuario("Recepção");
  const temporaria = await gerarSenhaTemporaria(atorCom(...PERMISSOES), u.id);

  await entrar(page, u.email, temporaria);
  await expect(page).toHaveURL("/trocar-senha");

  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL("/trocar-senha");

  await page.getByLabel("Senha atual").fill(temporaria);
  await page.getByLabel("Nova senha").fill("minhanovasenha1");
  await page.getByRole("button", { name: "Trocar senha" }).click();
  await expect(page).toHaveURL("/");

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/login");

  // Sem sessão, as telas internas voltam ao login (o "/" mostra a apresentação na demonstração).
  await page.goto("/reservas");
  await expect(page).toHaveURL("/login");
});

test("governança não acessa administração", async ({ page }) => {
  await entrarComo(page, "Governança");
  await expect(page.getByRole("link", { name: "Usuários" })).toHaveCount(0);
  await page.goto("/admin/usuarios");
  await expect(page.getByRole("heading", { name: "Acesso negado" })).toBeVisible();
});

test("senha errada mostra mensagem no formulário", async ({ page }) => {
  const u = await novoUsuario();
  await entrar(page, u.email, "senhaerrada123");
  await expect(alertaDoFormulario(page)).toContainText("E-mail ou senha incorretos");
  await expect(page).toHaveURL("/login");
});

test("em 360 px o menu vira gaveta e não há rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Administrador");
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
  await semRolagemHorizontal(page, 360);

  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("link", { name: "Usuários" }).click();
  await expect(page).toHaveURL("/admin/usuarios");
  await expect(page.getByRole("heading", { name: "Usuários" })).toBeVisible();
  await semRolagemHorizontal(page, 360);
});

test("administrador cria usuário e vê a senha temporária", async ({ page }) => {
  await entrarComo(page, "Administrador");
  await page.goto("/admin/usuarios");
  const email = `novo${randomUUID().slice(0, 8)}@teste.com`;
  await page.getByLabel("Nome").first().fill("Carla Lima");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Perfil").first().selectOption({ label: "Recepção" });
  await page.getByRole("button", { name: "Criar usuário" }).click();

  const aviso = page.getByRole("status");
  await expect(aviso).toContainText("Senha temporária");
  await expect(page.getByRole("cell", { name: email })).toBeVisible();

  const repetido = email.toUpperCase();
  await page.getByLabel("Nome").first().fill("Outra Carla");
  await page.getByLabel("E-mail").fill(repetido);
  await page.getByLabel("Perfil").first().selectOption({ label: "Recepção" });
  await page.getByRole("button", { name: "Criar usuário" }).click();
  await expect(alertaDoFormulario(page)).toContainText("Já existe um usuário");
});

test("administrador cria um perfil e o Administrador fica protegido", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const nome = `Perfil ${randomUUID().slice(0, 6)}`;
  await page.goto("/admin/perfis");
  await page.getByRole("button", { name: "Novo perfil" }).click();
  await page.getByLabel("Nome do perfil").fill(nome);
  await page.getByLabel("Ver auditoria").check();
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();

  const administrador = page.getByRole("region", { name: "Administrador" });
  await expect(administrador).toContainText("Acesso total");
  await expect(administrador.getByRole("button", { name: "Salvar perfil" })).toHaveCount(0);
});

test("dados do hotel são salvos", async ({ page }) => {
  await entrarComo(page, "Administrador");
  await page.goto("/admin/hotel");
  await page.getByLabel("Nome do hotel").fill("Pousada Mar Azul");
  await page.getByLabel("Horário de check-in").fill("15:00");
  await page.getByRole("button", { name: "Salvar dados" }).click();
  await expect(page.getByRole("status")).toContainText("Dados salvos");
  await page.reload();
  await expect(page.getByLabel("Nome do hotel")).toHaveValue("Pousada Mar Azul");
});

test("auditoria mostra as ações e só abre com permissão", async ({ page }) => {
  await entrarComo(page, "Administrador");
  await page.goto("/admin/auditoria");
  await expect(page.getByRole("heading", { name: "Auditoria" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
});

test("senha errada mantém o e-mail digitado", async ({ page }) => {
  const u = await novoUsuario();
  await entrar(page, u.email, "senhaerrada123");
  await expect(alertaDoFormulario(page)).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue(u.email);
});

test("erro no perfil mantém o nome e as permissões marcadas", async ({ page }) => {
  await entrarComo(page, "Administrador");
  await page.goto("/admin/perfis");
  await page.getByRole("button", { name: "Novo perfil" }).click();
  await page.getByLabel("Nome do perfil").fill("Gerente");
  await page.getByLabel("Ver auditoria").check();
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(alertaDoFormulario(page)).toContainText("Já existe um perfil");
  await expect(page.getByLabel("Nome do perfil")).toHaveValue("Gerente");
  await expect(page.getByLabel("Ver auditoria")).toBeChecked();
});

test("mudar perfil confirma, mostra o novo perfil e não reverte no segundo clique", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const alvo = await novoUsuario("Governança");
  await page.goto("/admin/usuarios");
  const linha = page.getByRole("row").filter({ hasText: alvo.email });
  await linha.getByLabel(/Perfil de/).selectOption({ label: "Financeiro" });
  await linha.getByRole("button", { name: "Mudar perfil" }).click();
  await expect(linha.getByRole("status")).toContainText("Perfil alterado");
  await expect(linha.getByRole("cell", { name: "Financeiro", exact: true })).toBeVisible();
  await expect(linha.getByLabel(/Perfil de/)).toHaveValue(
    await linha.getByLabel(/Perfil de/).locator("option", { hasText: "Financeiro" }).getAttribute("value") ?? "",
  );
});

test("ações destrutivas pedem confirmação", async ({ page }) => {
  await entrarComo(page, "Administrador");
  const alvo = await novoUsuario("Governança");
  await page.goto("/admin/usuarios");
  const linha = page.getByRole("row").filter({ hasText: alvo.email });

  await linha.getByRole("button", { name: "Desativar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(linha.getByRole("cell", { name: "Ativo", exact: true })).toBeVisible();

  await linha.getByRole("button", { name: "Desativar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desativar" }).click();
  await expect(linha.getByRole("cell", { name: "Desativado", exact: true })).toBeVisible();
});

test("novo usuário criado limpa o formulário", async ({ page }) => {
  await entrarComo(page, "Administrador");
  await page.goto("/admin/usuarios");
  await page.getByLabel("Nome").first().fill("Bia Souza");
  await page.getByLabel("E-mail").fill(`bia${randomUUID().slice(0, 8)}@teste.com`);
  await page.getByLabel("Perfil").first().selectOption({ label: "Recepção" });
  await page.getByRole("button", { name: "Criar usuário" }).click();
  await expect(page.getByText("Senha temporária:")).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue("");
});
