// O que é: testes do modo demonstração em um navegador real (o servidor de teste roda com DEMO=1).
// Onde é usado: "npm run test:e2e".

import { eq } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { db } from "../../src/lib/db";
import { usuarios } from "../../src/modules/acesso/schema";
import { novoUsuario } from "../apoio/fabricas";

// Garante a conta de demonstração do perfil (o banco de teste é limpo entre os arquivos).
async function contaDemo(perfil: string, email: string) {
  const [existe] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
  if (!existe) await novoUsuario(perfil, email);
}

test("visitante entra como Gerente sem senha e vê o aviso de demonstração", async ({ page }) => {
  await contaDemo("Gerente", "gerente@demo.local");
  await page.goto("/login");
  await expect(page.getByRole("note")).toContainText("demonstração");
  await page.getByRole("button", { name: "Entrar como Gerente" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("note")).toContainText("demonstração");
  await expect(page.getByRole("link", { name: "Relatórios" }).first()).toBeVisible();
});

test("os botões cobrem os perfis de demonstração, e o administrador fica de fora", async ({ page }) => {
  await page.goto("/login");
  for (const perfil of ["Gerente", "Recepção", "Governança", "Financeiro"])
    await expect(page.getByRole("button", { name: `Entrar como ${perfil}` })).toBeVisible();
  await expect(page.getByRole("button", { name: /Administrador/ })).toHaveCount(0);
});
