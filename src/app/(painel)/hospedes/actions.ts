// O que é: as ações de salvar hóspede e ver o documento completo.
// Onde é usado: formulario.tsx e documento.tsx desta pasta.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lerTexto } from "@/lib/campos";
import { executarAcao, type ResultadoAcao } from "@/lib/acao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { formatarCPF } from "@/modules/hospedes/rules";
import {
  atualizarHospede,
  criarHospede,
  verDocumentoCompleto,
  type DadosHospede,
} from "@/modules/hospedes/service";

const CAMPOS = [
  "nome",
  "nacionalidade",
  "cpf",
  "passaporte",
  "nascimento",
  "sexo",
  "profissao",
  "telefone",
  "email",
  "cep",
  "endereco",
  "cidade",
  "uf",
  "pais",
  "procedencia",
  "destino",
] as const;

// Cria o hóspede e abre a ficha, ou salva as alterações de um hóspede existente.
export async function salvarHospedeAcao(
  _e: ResultadoAcao<void> | null,
  d: FormData,
): Promise<ResultadoAcao<void>> {
  return executarAcao(async () => {
    const ator = await obterAtor();
    const dados = Object.fromEntries(CAMPOS.map((c) => [c, lerTexto(d, c)])) as DadosHospede;
    const id = lerTexto(d, "id");
    if (id) {
      await atualizarHospede(ator, id, dados);
      revalidatePath(`/hospedes/${id}`);
      return;
    }
    const novo = await criarHospede(ator, dados);
    redirect(`/hospedes/${novo.id}`);
  });
}

// Mostra o CPF e o passaporte completos. Fica registrado na auditoria.
export async function verDocumentoAcao(
  _e: ResultadoAcao<{ cpf: string | null; passaporte: string | null }> | null,
  d: FormData,
): Promise<ResultadoAcao<{ cpf: string | null; passaporte: string | null }>> {
  return executarAcao(async () => {
    const doc = await verDocumentoCompleto(await obterAtor(), lerTexto(d, "id"));
    return { cpf: doc.cpf && formatarCPF(doc.cpf), passaporte: doc.passaporte };
  });
}
