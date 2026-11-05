import { expect, type Page } from "@playwright/test";
import { novoUsuario } from "../src/test/fabricas";

export async function entrar(page: Page, email: string, senha: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function entrarComo(page: Page, perfil: string) {
  const usuario = await novoUsuario(perfil);
  await entrar(page, usuario.email, usuario.senha);
  await expect(page).toHaveURL("/");
  return usuario;
}

export async function semRolagemHorizontal(page: Page, largura: number) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll).toBeLessThanOrEqual(largura);
}

// O Next mantém um anunciador de rotas com role="alert" em toda página.
export function alertaDoFormulario(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}
