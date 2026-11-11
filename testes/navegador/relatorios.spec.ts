// O que é: testes do dashboard e dos relatórios em um navegador real.
// Onde é usado: "npm run test:e2e".

import { expect, test } from "@playwright/test";
import { adicionarDias, hojeBrasil } from "../../src/lib/datas";
import { fazerCheckin } from "../../src/modules/hospedagens/service";
import { entrarComo, semRolagemHorizontal } from "./ajuda";
import { atorCom, novaCategoria, novaReserva, novoPagamento, novoQuarto } from "../apoio/fabricas";

const hoje = hojeBrasil();

// Uma chegada hoje e um hóspede já no quarto, com um pagamento.
async function diaComMovimento() {
  const categoria = await novaCategoria({ valorBase: 25000 });
  const chegada = await novaReserva({
    quartoId: (await novoQuarto({ categoriaId: categoria.id })).id,
    entrada: hoje,
    saida: adicionarDias(hoje, 1),
    titular: { nome: "Helena Chegada" },
  });
  const hospedado = await novaReserva({
    quartoId: (await novoQuarto({ categoriaId: categoria.id })).id,
    entrada: hoje,
    saida: adicionarDias(hoje, 2),
    titular: { nome: "Igor Hospedado" },
  });
  await fazerCheckin(atorCom("hospedagens.checkin"), { reservaId: hospedado.id, acompanhantes: [] });
  await novoPagamento({ reservaId: hospedado.id, valor: 12345 });
  return { chegada, hospedado };
}

test("dashboard mostra chegadas com link para a reserva", async ({ page }) => {
  const { chegada } = await diaComMovimento();
  await entrarComo(page, "Gerente");
  const chegadas = page.getByRole("region", { name: "Chegadas de hoje" });
  await chegadas.getByRole("link", { name: /Helena Chegada/ }).click();
  await expect(page).toHaveURL(`/reservas/${chegada.id}`);
});

test("gerente vê a receita do dia; recepção não vê receita", async ({ page }) => {
  await diaComMovimento();
  await entrarComo(page, "Gerente");
  await expect(page.getByText("Receita de hoje")).toBeVisible();
  await page.context().clearCookies();
  await entrarComo(page, "Recepção");
  await expect(page.getByRole("region", { name: "Chegadas de hoje" })).toBeVisible();
  await expect(page.getByText("Receita de hoje")).toHaveCount(0);
  await expect(page.getByText("Saldos em aberto")).toHaveCount(0);
});

test("relatório filtra por período, exporta CSV e abre versão para impressão", async ({ page }) => {
  await diaComMovimento();
  await entrarComo(page, "Gerente");
  await page.goto("/relatorios");
  await page.getByRole("link", { name: "Movimentações financeiras" }).click();
  await page.getByLabel("De", { exact: true }).fill(hoje);
  await page.getByLabel("Até", { exact: true }).fill(hoje);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(new RegExp(`de=${hoje}&ate=${hoje}`));
  await expect(page.getByRole("cell", { name: "PIX" })).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exportar CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^movimentacoes-.*\.csv$/);

  await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Filtrar" })).toBeHidden();
});

test("rota de CSV recusa quem não tem permissão", async ({ page }) => {
  await entrarComo(page, "Recepção");
  const resposta = await page.request.get(`/relatorios/movimentacoes/csv?de=${hoje}&ate=${hoje}`);
  expect(resposta.status()).toBe(403);
});

test("dashboard sem rolagem horizontal em 360 px", async ({ page }) => {
  await diaComMovimento();
  await page.setViewportSize({ width: 360, height: 740 });
  await entrarComo(page, "Gerente");
  await expect(page.getByRole("region", { name: "Chegadas de hoje" })).toBeVisible();
  await semRolagemHorizontal(page, 360);
});
