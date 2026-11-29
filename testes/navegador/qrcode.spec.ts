// O que é: testes dos QR Codes em um navegador real: página do hóspede, porta do quarto e folha de impressão.
// Onde é usado: "npm run test:e2e".

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { db } from "../../src/lib/db";
import { adicionarDias, hojeBrasil } from "../../src/lib/datas";
import { lancarExtra } from "../../src/modules/cobranca/service";
import { fazerCheckin } from "../../src/modules/hospedagens/service";
import { salvarHotel, obterHotel } from "../../src/modules/hotel/service";
import { garantirLink, revogarLink } from "../../src/modules/qrcode/service";
import { entrarComo } from "./ajuda";
import { atorCom, novaCategoria, novaReserva, novoQuarto, novoUsuario } from "../apoio/fabricas";

const hoje = hojeBrasil();

// Hóspede no quarto, com um extra lançado, e o token do link dele.
async function hospedado() {
  const categoria = await novaCategoria({ valorBase: 20000 });
  const quarto = await novoQuarto({ categoriaId: categoria.id });
  const r = await novaReserva({
    quartoId: quarto.id,
    entrada: hoje,
    saida: adicionarDias(hoje, 2),
    titular: { nome: "Mariana Prado Costa", telefone: "11988887777" },
  });
  await fazerCheckin(atorCom("hospedagens.checkin"), { reservaId: r.id, acompanhantes: [] });
  await lancarExtra(atorCom("contas.lancar_extra"), { reservaId: r.id, descricao: "Frigobar", valor: 1500 });
  const { token } = await garantirLink(db, r.id);
  return { reserva: r, quarto, token };
}

test("hóspede abre o link sem login", async ({ page }) => {
  const atual = await obterHotel(db);
  await salvarHotel(atorCom("hotel.configurar"), { ...atual, nome: "Pousada QR", wifiRede: "PousadaQR", wifiSenha: "senha-do-wifi" });
  const { quarto, token } = await hospedado();
  await page.goto(`/r/${token}`);
  await expect(page.getByRole("heading", { name: "Olá, Mariana" })).toBeVisible();
  await expect(page.getByText(`Quarto ${quarto.numero}`)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Frigobar" })).toBeVisible();
  await expect(page.getByText("senha-do-wifi")).toBeVisible();
  await expect(page.getByText("Saldo")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator("body")).not.toContainText(/Costa|11988887777/);
});

test("link revogado e token inventado mostram a mesma página", async ({ page }) => {
  const { reserva, token } = await hospedado();
  await revogarLink(atorCom("links.revogar"), reserva.id);
  await page.goto(`/r/${token}`);
  const revogado = await page.locator("main").innerText();
  await page.goto(`/r/${randomUUID()}`);
  expect(await page.locator("main").innerText()).toBe(revogado);
  await expect(page.getByRole("heading", { name: "Link indisponível" })).toBeVisible();
});

test("QR da porta sem login leva ao login e, após entrar, à ficha do quarto", async ({ page }) => {
  const quarto = await novoQuarto();
  await page.goto(`/q/${quarto.codigoQr}`);
  await expect(page).toHaveURL(/\/login\?voltar=/);
  await expect(page.locator("body")).not.toContainText(`Quarto ${quarto.numero}`);
  const u = await novoUsuario("Governança");
  await page.getByLabel("E-mail").fill(u.email);
  await page.getByLabel("Senha").fill(u.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/quartos\\?quarto=${quarto.id}`));
  await expect(page.getByRole("heading", { name: `Quarto ${quarto.numero}` })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("login não segue endereço externo em voltar", async ({ page }) => {
  const u = await novoUsuario("Recepção");
  await page.goto("/login?voltar=//exemplo.com");
  await page.getByLabel("E-mail").fill(u.email);
  await page.getByLabel("Senha").fill(u.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test('código de quarto inexistente, logado, mostra "não encontrado"', async ({ page }) => {
  await entrarComo(page, "Governança");
  await page.goto(`/q/${randomUUID()}`);
  await expect(page.getByText("Quarto não encontrado")).toBeVisible();
});

test("folha de QR Codes lista todos os quartos ativos e tem versão de impressão", async ({ page }) => {
  const a = await novoQuarto();
  const b = await novoQuarto();
  await entrarComo(page, "Gerente");
  await page.goto("/admin/quartos/qrcodes");
  for (const q of [a, b]) await expect(page.getByRole("figure", { name: `Quarto ${q.numero}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeHidden();
});

test("ficha da reserva mostra e revoga o link", async ({ page }) => {
  const { reserva, token } = await hospedado();
  await entrarComo(page, "Gerente");
  await page.goto(`/reservas/${reserva.id}`);
  const secao = page.getByRole("region", { name: "Link do hóspede" });
  await expect(secao.getByText(`/r/${token}`)).toBeVisible();
  await secao.getByRole("button", { name: "Revogar link" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revogar link" }).click();
  await expect(secao.getByText(`/r/${token}`)).toBeHidden();
  await expect(secao.getByText(/\/r\//)).toBeVisible();
});
