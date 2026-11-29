// O que é: testes da página de apresentação (o servidor de teste roda com DEMO=1).
// Onde é usado: "npm run test:e2e".

import { expect, test } from "@playwright/test";
import { entrarComo, semRolagemHorizontal } from "./ajuda";

test("visitante sem login vê a apresentação no endereço principal", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("img", { name: /Mapa de reservas/ })).toBeVisible();
  await page.getByRole("link", { name: "Testar agora" }).first().click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("button", { name: "Entrar como Recepção" })).toBeVisible();
});

test("quem volta com uma sessão que já acabou vê a apresentação de novo", async ({ page, context }) => {
  await context.addCookies([{ name: "sessao_hotel", value: "sessao-que-nao-existe", url: "http://localhost:3100" }]);
  await page.goto("/");
  await expect(page.getByRole("img", { name: /Mapa de reservas/ })).toBeVisible();
});

test("quem está logado continua indo para o painel", async ({ page }) => {
  await entrarComo(page, "Gerente");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /^Olá,/ })).toBeVisible();
});

test("a apresentação pode ser indexada pelo Google e cabe no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
  await semRolagemHorizontal(page, 360);
});
