// O que é: testes dos dados do hotel.
// Onde é usado: "npm run test:int".

import { beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { ErroPermissao, ErroValidacao } from "@/lib/erros";
import { limparBanco } from "@testes/apoio/db";
import { atorCom } from "@testes/apoio/fabricas";
import { hotel } from "@/modules/hotel/schema";
import { obterHotel, salvarHotel } from "@/modules/hotel/service";

beforeEach(limparBanco);

const config = atorCom("hotel.configurar");

it("cria a linha na primeira leitura com o prazo de 5 anos", async () => {
  expect((await obterHotel()).prazoGuardaAnos).toBe(5);
  await obterHotel();
  expect(await db.colecao(hotel).listar()).toHaveLength(1);
});

it("salva e mantém uma única linha", async () => {
  const h = await obterHotel();
  await salvarHotel(config, { ...h, nome: "Pousada", wifiRede: "Hospedes", wifiSenha: "123" });
  expect(await obterHotel()).toMatchObject({ nome: "Pousada", wifiRede: "Hospedes" });
  expect(await db.colecao(hotel).listar()).toHaveLength(1);
});

it("o banco recusa uma segunda linha", async () => {
  await obterHotel();
  await expect(db.colecao(hotel).inserir({ id: 2 })).rejects.toBeDefined();
});

it("recusa dados inválidos", async () => {
  const h = await obterHotel();
  await expect(salvarHotel(config, { ...h, prazoGuardaAnos: 0 })).rejects.toBeInstanceOf(ErroValidacao);
  await expect(salvarHotel(config, { ...h, nome: "X", prazoGuardaAnos: 99999999999 })).rejects.toBeInstanceOf(
    ErroValidacao,
  );
  await expect(salvarHotel(config, { ...h, nome: "  " })).rejects.toBeInstanceOf(ErroValidacao);
  await expect(salvarHotel(config, { ...h, nome: "X", horarioCheckin: "25:00" })).rejects.toBeInstanceOf(
    ErroValidacao,
  );
});

it("exige permissão para salvar", async () => {
  const h = await obterHotel();
  await expect(salvarHotel(atorCom(), h)).rejects.toBeInstanceOf(ErroPermissao);
});
