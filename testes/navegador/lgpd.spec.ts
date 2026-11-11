// O que é: testes da exportação e anonimização de hóspedes em um navegador real.
// Onde é usado: "npm run test:e2e".

import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { db } from "../../src/lib/db";
import { reservas } from "../../src/modules/reservas/schema";
import { cancelarReserva } from "../../src/modules/reservas/service";
import { entrarComo } from "./ajuda";
import { atorCom, cpfValido, novaReserva, novoHospede } from "../apoio/fabricas";

// Hóspede com uma reserva cancelada (sem saldo), opcionalmente com saída antiga.
async function hospedeSemPendencias(nome: string, saidaAntiga?: string) {
  const cpf = cpfValido();
  const h = await novoHospede({ nome, cpf });
  const r = await novaReserva({ titularId: h.id });
  await cancelarReserva(atorCom("reservas.cancelar"), { reservaId: r.id, motivo: "Desistiu" });
  if (saidaAntiga) await db.update(reservas).set({ entrada: "2019-12-30", saida: saidaAntiga }).where(eq(reservas.id, r.id));
  return { ...h, cpf };
}

test("gerente anonimiza pela ficha do hóspede depois de confirmar", async ({ page }) => {
  const h = await hospedeSemPendencias("Teresa Anonimizar");
  await entrarComo(page, "Gerente");
  await page.goto(`/hospedes/${h.id}`);
  const secao = page.getByRole("region", { name: "Privacidade (LGPD)" });
  await secao.getByRole("button", { name: "Anonimizar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Anonimizar" }).click();
  await expect(page.getByRole("heading", { name: "Hóspede anonimizado" })).toBeVisible();
  await expect(page.getByText(/Cadastro anonimizado em/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Teresa");
});

test("exporta os dados do hóspede em JSON, com o documento completo", async ({ page }) => {
  const h = await hospedeSemPendencias("Ulisses Exportar");
  await entrarComo(page, "Gerente");
  await page.goto(`/hospedes/${h.id}`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Exportar dados" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^hospede-.*\.json$/);
  const conteudo = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(conteudo.hospede).toMatchObject({ nome: "Ulisses Exportar", cpf: h.cpf });
});

test("tela LGPD lista quem passou do prazo de guarda", async ({ page }) => {
  const antigo = await hospedeSemPendencias("Vera Prazo Vencido", "2020-01-01");
  const recente = await hospedeSemPendencias("Wagner Recente");
  await entrarComo(page, "Gerente");
  await page.getByRole("link", { name: "LGPD" }).first().click();
  await expect(page).toHaveURL("/admin/lgpd");
  await expect(page.getByRole("link", { name: antigo.nome })).toBeVisible();
  await expect(page.getByRole("link", { name: recente.nome })).toHaveCount(0);
});

test("recepção não vê exportar nem anonimizar", async ({ page }) => {
  const h = await hospedeSemPendencias("Xavier Recepcao");
  await entrarComo(page, "Recepção");
  await page.goto(`/hospedes/${h.id}`);
  await expect(page.getByRole("heading", { name: "Xavier Recepcao" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Privacidade (LGPD)" })).toHaveCount(0);
  expect((await page.request.get(`/hospedes/${h.id}/exportar`)).status()).toBe(403);
});
