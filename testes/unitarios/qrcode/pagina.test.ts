// O que é: testes das regras de privacidade da página do hóspede.
// Onde é usado: "npm run test:unit".

import { expect, it } from "vitest";
import { montarPaginaHospede } from "@/modules/qrcode/pagina";

const hotel = {
  id: 1,
  nome: "Pousada do Mar",
  documento: "12.345.678/0001-90",
  telefone: "(11) 3333-4444",
  email: "contato@pousada.test",
  endereco: "Av. Beira-Mar, 100",
  horarioCheckin: "14:00",
  horarioCheckout: "12:00",
  regras: "Silêncio após as 22h.",
  wifiRede: "Pousada",
  wifiSenha: "wifi-secreta",
  prazoGuardaAnos: 5,
};

const r = {
  situacao: "confirmada" as const,
  titularNome: "João Vitor Silva",
  entrada: "2026-11-10",
  saida: "2026-11-12",
  quarto: "12",
  cpf: "52998224725",
  telefone: "11999999999",
  endereco: "Rua X",
};

const base = {
  hotel,
  reserva: r,
  conta: { noites: 60000, extras: 1500, descontos: 0, total: 61500, pago: 20000, saldo: 41500 },
  itens: [{ tipo: "extra" as const, descricao: "Frigobar", valor: 1500 }],
};

it("mostra só o primeiro nome e nunca CPF, telefone ou endereço do hóspede", () => {
  const p = montarPaginaHospede({ ...base, reserva: { ...r, situacao: "em_hospedagem" } });
  expect(p.primeiroNome).toBe("João");
  expect(JSON.stringify(p)).not.toMatch(/Silva|52998224725|11999999999|Rua X/);
  expect(p).toMatchObject({ quarto: "12", entrada: "2026-11-10", saida: "2026-11-12", saldo: 41500 });
  expect(p.itens).toEqual([{ tipo: "extra", descricao: "Frigobar", valor: 1500 }]);
});

it("a senha do Wi-Fi só aparece durante a estadia", () => {
  expect(montarPaginaHospede({ ...base, reserva: { ...r, situacao: "em_hospedagem" } }).wifi).toEqual({
    rede: "Pousada",
    senha: "wifi-secreta",
  });
  expect(montarPaginaHospede({ ...base, reserva: { ...r, situacao: "confirmada" } }).wifi).toBeNull();
  expect(montarPaginaHospede({ ...base, reserva: { ...r, situacao: "concluida" } }).wifi).toBeNull();
});

it("não mostra o documento do hotel nem o prazo de guarda", () => {
  const p = montarPaginaHospede(base);
  expect(JSON.stringify(p)).not.toMatch(/12\.345\.678|prazoGuarda/);
});
