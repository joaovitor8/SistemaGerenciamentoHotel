// O que é: atalhos para os testes no navegador.
// Onde é usado: testes/navegador/acesso.spec.ts.

import { expect, type Page } from "@playwright/test";
import { novoUsuario } from "../apoio/fabricas";

// Preenche e envia o formulário de login.
export async function entrar(page: Page, email: string, senha: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

// Cria um usuário do perfil informado e entra com ele.
export async function entrarComo(page: Page, perfil: string) {
  const usuario = await novoUsuario(perfil);
  await entrar(page, usuario.email, usuario.senha);
  await expect(page).toHaveURL("/");
  return usuario;
}

// Confere que a página cabe na largura da tela.
export async function semRolagemHorizontal(page: Page, largura: number) {
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll).toBeLessThanOrEqual(largura);
}

// Localiza o aviso de erro do formulário.
// O Next mantém um anunciador de rotas com role="alert" em toda página.
export function alertaDoFormulario(page: Page) {
  return page.locator('[role="alert"]:not(#__next-route-announcer__)');
}
