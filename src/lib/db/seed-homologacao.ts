// O que é: preenche um banco NOVO com dados fictícios para a homologação com o cliente.
// Onde é usado: "npm run seed:homologacao" e, no servidor, dist-scripts/seed-homologacao.cjs.
// Precisa de "npm run instalar" antes (usa o primeiro usuário como autor). Em produção só roda com HOMOLOGACAO=1.

import "dotenv/config";
import { asc } from "drizzle-orm";
import { adicionarDias, hojeBrasil } from "@/lib/datas";
import { PERMISSOES } from "@/modules/acesso/permissoes";
import { usuarios } from "@/modules/acesso/schema";
import type { Ator } from "@/modules/acesso/service";
import { criarDespesa, salvarCategoriaDespesa } from "@/modules/caixa/despesas";
import { abrirTurno } from "@/modules/caixa/service";
import { registrarPagamento } from "@/modules/cobranca/pagamentos";
import { lancarExtra } from "@/modules/cobranca/service";
import { fazerCheckin } from "@/modules/hospedagens/service";
import { criarHospede } from "@/modules/hospedes/service";
import { obterHotel, salvarHotel } from "@/modules/hotel/service";
import { quartos } from "@/modules/quartos/schema";
import { salvarCategoria, salvarQuarto } from "@/modules/quartos/service";
import { cancelarReserva, criarReserva } from "@/modules/reservas/service";
import { db } from "./index";

// CPF válido a partir de 9 dígitos (calcula os dois dígitos verificadores). Só para dados fictícios.
function cpfDe(base: string): string {
  const d = base.split("").map(Number);
  for (const tamanho of [9, 10]) {
    const soma = d.slice(0, tamanho).reduce((s, n, i) => s + n * (tamanho + 1 - i), 0);
    d.push(((soma * 10) % 11) % 10);
  }
  return d.join("");
}

async function semear() {
  if (process.env.NODE_ENV === "production" && process.env.HOMOLOGACAO !== "1")
    throw new Error("Em produção, defina HOMOLOGACAO=1 para confirmar que este é o banco de homologação.");
  const [admin] = await db.select().from(usuarios).orderBy(asc(usuarios.criadoEm)).limit(1);
  if (!admin) throw new Error("Rode a instalação (npm run instalar) antes do seed.");
  if ((await db.select({ id: quartos.id }).from(quartos).limit(1)).length > 0)
    throw new Error("O banco já tem quartos. O seed de homologação é só para um banco novo.");
  const ator: Ator = { usuarioId: admin.id, nome: admin.nome, permissoes: new Set(PERMISSOES) };
  const hoje = hojeBrasil();

  await salvarHotel(ator, {
    ...(await obterHotel(db)),
    nome: "Pousada Homologação",
    telefone: "(11) 3000-0000",
    email: "contato@homologacao.local",
    endereco: "Rua Fictícia, 100 - Centro",
    regras: "Silêncio após as 22h. Café da manhã das 7h às 10h.",
    wifiRede: "Pousada-Hospedes",
    wifiSenha: "bem-vindo-2026",
  });

  const standard = await salvarCategoria(ator, { nome: "Standard", capacidade: 2, valorBase: 25000 });
  const luxo = await salvarCategoria(ator, { nome: "Luxo", capacidade: 3, valorBase: 40000 });
  const q: Record<string, string> = {};
  for (const numero of ["101", "102", "103", "104"]) q[numero] = (await salvarQuarto(ator, { numero, categoriaId: standard.id })).id;
  for (const numero of ["201", "202"]) q[numero] = (await salvarQuarto(ator, { numero, categoriaId: luxo.id })).id;

  const hospede = (nome: string, base: string, extra: object = {}) =>
    criarHospede(ator, { nome, nacionalidade: "Brasil", cpf: cpfDe(base), telefone: "(11) 90000-0000", ...extra });
  const ana = await hospede("Ana Fictícia Souza", "100000001", { cidade: "São Paulo", uf: "SP" });
  const bruno = await hospede("Bruno Exemplo Lima", "100000002", { cidade: "Campinas", uf: "SP" });
  const carla = await hospede("Carla Teste Rocha", "100000003");
  const davi = await hospede("Davi Modelo Alves", "100000004");
  const emma = await criarHospede(ator, { nome: "Emma Sample", nacionalidade: "Alemanha", passaporte: "C01X00T47" });

  await abrirTurno(ator, { valorInicial: 20000 });

  // Ana: hospedada há pouco, com extra, pagamento em PIX e em dinheiro.
  const r1 = await criarReserva(ator, {
    titularId: ana.id, quartoId: q["101"], entrada: hoje, saida: adicionarDias(hoje, 2), numeroHospedes: 2, situacao: "confirmada",
  });
  await fazerCheckin(ator, { reservaId: r1.id, acompanhantes: [{ nome: "Acompanhante Fictício" }] });
  await lancarExtra(ator, { reservaId: r1.id, descricao: "Frigobar", valor: 3500 });
  await registrarPagamento(ator, { reservaId: r1.id, forma: "pix", valor: 25000, chaveIdempotencia: "seed-r1-pix" });
  await registrarPagamento(ator, { reservaId: r1.id, forma: "dinheiro", valor: 10000, chaveIdempotencia: "seed-r1-din" });

  // Bruno: chega hoje, pagou sinal no crédito em 3x.
  const r2 = await criarReserva(ator, {
    titularId: bruno.id, quartoId: q["201"], entrada: hoje, saida: adicionarDias(hoje, 3), numeroHospedes: 1, situacao: "confirmada",
  });
  await registrarPagamento(ator, {
    reservaId: r2.id, forma: "cartao_credito", valor: 60000, parcelas: 3, taxaBp: 299, chaveIdempotencia: "seed-r2-cred",
  });

  // Carla: reserva futura, ainda pendente. Davi: cancelou e ficou com multa a pagar. Emma: estrangeira, futura.
  await criarReserva(ator, {
    titularId: carla.id, quartoId: q["102"], entrada: adicionarDias(hoje, 5), saida: adicionarDias(hoje, 8), numeroHospedes: 2, situacao: "pendente",
  });
  const r4 = await criarReserva(ator, {
    titularId: davi.id, quartoId: q["103"], entrada: adicionarDias(hoje, 2), saida: adicionarDias(hoje, 4), numeroHospedes: 1, situacao: "confirmada",
  });
  await cancelarReserva(ator, { reservaId: r4.id, motivo: "Mudança de planos (fictício)" });
  await lancarExtra(ator, { reservaId: r4.id, descricao: "Multa de cancelamento", valor: 5000 });
  await criarReserva(ator, {
    titularId: emma.id, quartoId: q["202"], entrada: adicionarDias(hoje, 10), saida: adicionarDias(hoje, 12), numeroHospedes: 1, situacao: "confirmada",
  });

  const lavanderia = await salvarCategoriaDespesa(ator, { nome: "Lavanderia" });
  await criarDespesa(ator, { categoriaId: lavanderia.id, descricao: "Lavagem de enxoval", valor: 8000, data: hoje, situacao: "paga", forma: "pix" });
  await criarDespesa(ator, { categoriaId: lavanderia.id, descricao: "Troco para a lavanderia", valor: 2000, data: hoje, situacao: "paga", forma: "dinheiro", doCaixa: true });
}

semear()
  .then(() => {
    console.log("Dados de homologação criados.");
    process.exit(0);
  })
  .catch((erro) => {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exit(1);
  });
