// O que é: cria dados prontos para os testes.
// Onde é usado: testes/unitarios, testes/integracao e testes/navegador.

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Permissao } from "@/modules/acesso/permissoes";
import { perfis, usuarios } from "@/modules/acesso/schema";
import { gerarHashSenha } from "@/modules/acesso/senha";
import { garantirPerfisIniciais, type Ator } from "@/modules/acesso/service";
import { criarHospede, type DadosHospede } from "@/modules/hospedes/service";
import { salvarCategoria, salvarQuarto } from "@/modules/quartos/service";
import { criarReserva } from "@/modules/reservas/service";
import { registrarPagamento, type FormaPagamento } from "@/modules/cobranca/pagamentos";
import { adicionarDias, hojeBrasil } from "@/lib/datas";

// Cria um usuário fictício com as permissões informadas.
export function atorCom(...permissoes: Permissao[]): Ator {
  return { usuarioId: randomUUID(), nome: "Teste", permissoes: new Set(permissoes) };
}

// Grava um usuário real no banco de teste e devolve o login.
export async function novoUsuario(perfil = "Recepção", emailFixo?: string) {
  await garantirPerfisIniciais();
  const [p] = await db.select().from(perfis).where(eq(perfis.nome, perfil));
  const senha = "senhasegura1";
  const email = emailFixo ?? `u${randomUUID().slice(0, 8)}@teste.com`;
  const [u] = await db
    .insert(usuarios)
    .values({ nome: `Usuário ${perfil}`, email, senhaHash: await gerarHashSenha(senha), perfilId: p.id })
    .returning({ id: usuarios.id });
  return { id: u.id, email, senha };
}

// Grava um hóspede no banco de teste.
export async function novoHospede(campos: Partial<DadosHospede> = {}) {
  return criarHospede(atorCom("hospedes.editar"), {
    nome: "Hóspede Teste",
    nacionalidade: "BR",
    ...campos,
  });
}

// Grava uma categoria de quarto no banco de teste.
export async function novaCategoria(
  campos: Partial<{ nome: string; capacidade: number; valorBase: number }> = {},
) {
  const dados = {
    nome: `Categoria ${randomUUID().slice(0, 6)}`,
    capacidade: 2,
    valorBase: 30000,
    ...campos,
  };
  const { id } = await salvarCategoria(atorCom("quartos.configurar"), dados);
  return { id, ...dados };
}

// Grava um quarto no banco de teste. Cria uma categoria se nenhuma for informada.
export async function novoQuarto(campos: Partial<{ numero: string; categoriaId: string }> = {}) {
  const categoriaId = campos.categoriaId ?? (await novaCategoria()).id;
  const numero = campos.numero ?? randomUUID().slice(0, 6);
  const { id, codigoQr } = await salvarQuarto(atorCom("quartos.configurar"), { numero, categoriaId });
  return { id, codigoQr, numero, categoriaId };
}

// Gera um CPF válido e aleatório, para cadastros sem conflito entre testes.
export function cpfValido(): string {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  if (new Set(base).size === 1) base[0] = (base[0] + 1) % 10;
  const digito = (numeros: number[]) => {
    const soma = numeros.reduce((s, n, i) => s + n * (numeros.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = digito(base);
  return [...base, d1, digito([...base, d1])].join("");
}

// Grava uma reserva pendente para amanhã, com titular que tem CPF e quarto novos.
export async function novaReserva(
  campos: {
    titular?: Partial<DadosHospede>;
    titularId?: string;
    quartoId?: string;
    entrada?: string;
    saida?: string;
    numeroHospedes?: number;
    situacao?: "pendente" | "confirmada";
  } = {},
) {
  const hoje = hojeBrasil();
  const entrada = campos.entrada ?? adicionarDias(hoje, 1);
  const titularId = campos.titularId ?? (await novoHospede({ cpf: cpfValido(), ...campos.titular })).id;
  const quartoId = campos.quartoId ?? (await novoQuarto()).id;
  return criarReserva(atorCom("reservas.criar"), {
    titularId,
    quartoId,
    entrada,
    saida: campos.saida ?? adicionarDias(entrada, 1),
    numeroHospedes: campos.numeroHospedes ?? 1,
    situacao: campos.situacao ?? "pendente",
  });
}

// Grava um pagamento numa reserva nova (ou na informada), já com caixa aberto se for dinheiro.
export async function novoPagamento(
  campos: { reservaId?: string; forma?: FormaPagamento; valor?: number; parcelas?: number } = {},
) {
  const reservaId = campos.reservaId ?? (await novaReserva()).id;
  return registrarPagamento(atorCom("pagamentos.registrar"), {
    reservaId,
    forma: campos.forma ?? "pix",
    valor: campos.valor ?? 10000,
    parcelas: campos.parcelas,
    chaveIdempotencia: randomUUID(),
  });
}
