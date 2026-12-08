// O que é: lê e salva os dados do hotel.
// Onde é usado: página e ação em src/app/(painel)/admin/hotel.

import { z } from "zod";
import { db, type Db, type DocDe } from "@/lib/db";
import { validar } from "@/lib/validacao";
import { exigirPermissao, type Ator } from "@/modules/acesso/service";
import { hotel } from "./schema";

// Os dados do hotel, sem o id interno.
export type Hotel = Omit<DocDe<typeof hotel>, "id">;

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

const esquemaHotel = z.object({
  nome: z.string().trim().min(1, "Informe o nome do hotel."),
  documento: z.string().trim(),
  telefone: z.string().trim(),
  email: z.string().trim(),
  endereco: z.string().trim(),
  horarioCheckin: z.string().regex(HORARIO, "Use o formato 14:00."),
  horarioCheckout: z.string().regex(HORARIO, "Use o formato 12:00."),
  regras: z.string(),
  wifiRede: z.string().trim(),
  wifiSenha: z.string(),
  prazoGuardaAnos: z
    .number("Informe o prazo em anos.")
    .int("Informe o prazo em anos inteiros.")
    .min(1, "Informe ao menos 1 ano.")
    .max(100, "Informe até 100 anos."),
});

// Lê os dados do hotel. Cria a linha se ela ainda não existir.
export async function obterHotel(tx: Db = db): Promise<Hotel> {
  const existente = await tx.colecao(hotel).buscar((h) => h.id === 1);
  const { id, ...dados } = existente ?? (await tx.colecao(hotel).inserir({ id: 1 }));
  void id;
  return dados;
}

// Valida e salva os dados do hotel.
export async function salvarHotel(ator: Ator, dados: Hotel): Promise<void> {
  exigirPermissao(ator, "hotel.configurar");
  const valores = validar(esquemaHotel, dados);
  await db.transacao(async (tx) => {
    const atualizados = await tx.colecao(hotel).atualizar((h) => h.id === 1, valores);
    if (atualizados.length === 0) await tx.colecao(hotel).inserir({ id: 1, ...valores });
  });
}
