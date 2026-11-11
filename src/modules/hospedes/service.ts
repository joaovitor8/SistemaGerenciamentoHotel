// O que é: cadastro, busca e consulta de documentos de hóspedes.
// Onde é usado: telas em src/app/(painel)/hospedes. Nas próximas fases, também em reservas.

import { and, count, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { ErroNaoEncontrado, ErroNegocio } from "@/lib/erros";
import { validar } from "@/lib/validacao";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { mascararDocumento, normalizarCPF, validarCPF } from "./rules";
import { hospedes } from "./schema";

export const HOSPEDES_POR_PAGINA = 50;

// Dados que a tela envia. Campos vazios são gravados como vazios (null).
export type DadosHospede = {
  nome: string;
  nacionalidade: string;
  cpf?: string;
  passaporte?: string;
  nascimento?: string;
  sexo?: string;
  profissao?: string;
  telefone?: string;
  email?: string;
  cep?: string;
  endereco?: string;
  cidade?: string;
  uf?: string;
  pais?: string;
  procedencia?: string;
  destino?: string;
};

// Hóspede como aparece nas telas, sempre com o documento mascarado.
export type Hospede = Omit<typeof hospedes.$inferSelect, "cpf" | "passaporte"> & {
  cpf: string | null;
  passaporte: string | null;
};

const textoOpcional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null);

const esquemaHospede = z.object({
  nome: z.string().trim().min(1, "Informe o nome."),
  nacionalidade: z.string().trim().min(2, "Informe a nacionalidade."),
  cpf: z
    .string()
    .optional()
    .transform((v) => (v ? normalizarCPF(v) : null))
    .refine((v) => v === null || validarCPF(v), "CPF inválido."),
  passaporte: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null)),
  nascimento: z
    .string()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
    .refine((v) => v === null || v <= hojeBrasil(), "A data de nascimento não pode ser futura."),
  sexo: textoOpcional,
  profissao: textoOpcional,
  telefone: textoOpcional,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || z.email().safeParse(v).success, "E-mail inválido."),
  cep: textoOpcional,
  endereco: textoOpcional,
  cidade: textoOpcional,
  uf: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null))
    .refine((v) => v === null || /^[A-Z]{2}$/.test(v), "Use a sigla do estado, como SP."),
  pais: textoOpcional,
  procedencia: textoOpcional,
  destino: textoOpcional,
});

// Troca o documento completo pela versão mascarada.
function paraTela(linha: typeof hospedes.$inferSelect): Hospede {
  return {
    ...linha,
    cpf: linha.cpf && mascararDocumento(linha.cpf),
    passaporte: linha.passaporte && mascararDocumento(linha.passaporte),
  };
}

// Lança CPF_DUPLICADO se outro hóspede já usa o CPF.
async function garantirCPFLivre(tx: Db, cpf: string | null, ignorarId?: string): Promise<void> {
  if (!cpf) return;
  const [dono] = await tx
    .select({ id: hospedes.id })
    .from(hospedes)
    .where(and(eq(hospedes.cpf, cpf), ignorarId ? ne(hospedes.id, ignorarId) : undefined));
  if (dono)
    throw new ErroNegocio(
      "CPF_DUPLICADO",
      "Já existe um hóspede com este CPF.",
      `/hospedes/${dono.id}`,
    );
}

// Diz se o erro do banco foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  const e = erro as { code?: string; cause?: { code?: string } };
  return (e.code ?? e.cause?.code) === "23505";
}

// Busca a linha completa do hóspede, ou lança ErroNaoEncontrado.
async function linhaDoHospede(tx: Db, id: string) {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Hóspede");
  const [linha] = await tx.select().from(hospedes).where(eq(hospedes.id, id));
  if (!linha) throw new ErroNaoEncontrado("Hóspede");
  return linha;
}

// Cadastra um hóspede. O documento é opcional e o CPF não pode se repetir.
export async function criarHospede(ator: Ator, dados: DadosHospede): Promise<Hospede> {
  exigirPermissao(ator, "hospedes.editar");
  const valores = validar(esquemaHospede, dados);
  try {
    return await db.transaction(async (tx) => {
      await garantirCPFLivre(tx, valores.cpf);
      const [linha] = await tx.insert(hospedes).values(valores).returning();
      return paraTela(linha);
    });
  } catch (erro) {
    if (ehUnicidade(erro)) await garantirCPFLivre(db, valores.cpf);
    throw erro;
  }
}

// Altera um hóspede. CPF ou passaporte em branco mantém o documento atual.
export async function atualizarHospede(ator: Ator, id: string, dados: DadosHospede): Promise<void> {
  exigirPermissao(ator, "hospedes.editar");
  const valores = validar(esquemaHospede, dados);
  const atual = await linhaDoHospede(db, id);
  const mudancas = {
    ...valores,
    cpf: valores.cpf ?? atual.cpf,
    passaporte: valores.passaporte ?? atual.passaporte,
  };
  try {
    await db.transaction(async (tx) => {
      await garantirCPFLivre(tx, mudancas.cpf, id);
      await tx.update(hospedes).set(mudancas).where(eq(hospedes.id, id));
    });
  } catch (erro) {
    if (ehUnicidade(erro)) await garantirCPFLivre(db, mudancas.cpf, id);
    throw erro;
  }
}

// Busca um hóspede pelo id, com o documento mascarado.
export async function obterHospede(ator: Ator, id: string, tx: Db = db): Promise<Hospede> {
  exigirPermissao(ator, "hospedes.ver");
  return paraTela(await linhaDoHospede(tx, id));
}

// Procura por nome (sem diferença de acentos), CPF ou passaporte, em páginas.
export async function buscarHospedes(
  ator: Ator,
  filtro: { termo: string; pagina: number },
): Promise<{ itens: Hospede[]; total: number }> {
  exigirPermissao(ator, "hospedes.ver");
  const texto = filtro.termo.trim();
  // Os acentos saem aqui, para o padrão chegar ao banco sem passar por unaccent.
  const semAcento = texto.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const padrao = `%${semAcento.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const digitos = normalizarCPF(texto);
  const pareceCPF = digitos.length >= 3 && /^[\d.\-\s]+$/.test(texto);
  // Sem a permissão de ver documento, só o documento completo encontra o hóspede.
  // A busca por pedaços permitiria descobrir o número inteiro aos poucos.
  const documentoParcial = ator.permissoes.has("hospedes.ver_documento");
  const onde = texto
    ? or(
        sql`unaccent(${hospedes.nome}) ilike ${padrao}`,
        documentoParcial
          ? ilike(hospedes.passaporte, padrao)
          : eq(hospedes.passaporte, texto.toUpperCase()),
        pareceCPF
          ? documentoParcial
            ? ilike(hospedes.cpf, `%${digitos}%`)
            : eq(hospedes.cpf, digitos)
          : undefined,
      )
    : undefined;
  const [{ total }] = await db.select({ total: count() }).from(hospedes).where(onde);
  const linhas = await db
    .select()
    .from(hospedes)
    .where(onde)
    .orderBy(sql`unaccent(lower(${hospedes.nome}))`)
    .limit(HOSPEDES_POR_PAGINA)
    .offset((Math.max(1, Math.floor(filtro.pagina)) - 1) * HOSPEDES_POR_PAGINA);
  return { itens: linhas.map(paraTela), total };
}

// Mostra o documento completo e registra quem viu na auditoria.
export async function verDocumentoCompleto(
  ator: Ator,
  id: string,
): Promise<{ cpf: string | null; passaporte: string | null }> {
  exigirPermissao(ator, "hospedes.ver_documento");
  const linha = await linhaDoHospede(db, id);
  await registrarAuditoria(db, {
    ator,
    acao: "hospede.ver_documento",
    entidade: "hospede",
    entidadeId: id,
  });
  return { cpf: linha.cpf, passaporte: linha.passaporte };
}

// Diz se o hóspede tem CPF ou passaporte. Usado no check-in.
export async function hospedeTemDocumento(tx: Db, id: string): Promise<boolean> {
  const linha = await linhaDoHospede(tx, id);
  return Boolean(linha.cpf || linha.passaporte);
}

// Devolve o nome do hóspede, ou lança ErroNaoEncontrado. Usado ao criar reservas.
export async function obterNomeHospede(tx: Db, id: string): Promise<string> {
  return (await linhaDoHospede(tx, id)).nome;
}

// Cadastro completo, com documento, travado até o fim da transação. Usado pela LGPD (exportar e anonimizar).
export async function travarHospede(tx: Db, id: string) {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Hóspede");
  const [linha] = await tx.select().from(hospedes).where(eq(hospedes.id, id)).for("update");
  if (!linha) throw new ErroNaoEncontrado("Hóspede");
  return linha;
}

// Hóspedes ainda não anonimizados, com a data do cadastro. Usado pela lista de elegíveis da LGPD.
export function hospedesNaoAnonimizados(tx: Db) {
  return tx
    .select({ id: hospedes.id, nome: hospedes.nome, criadoEm: hospedes.criadoEm })
    .from(hospedes)
    .where(isNull(hospedes.anonimizadoEm));
}

// Troca os dados pessoais por "Hóspede anonimizado" e vazios. Chamado pela LGPD, na transação dela.
export async function apagarDadosPessoais(tx: Db, id: string): Promise<void> {
  await tx
    .update(hospedes)
    .set({
      nome: "Hóspede anonimizado",
      cpf: null,
      passaporte: null,
      nascimento: null,
      sexo: null,
      profissao: null,
      telefone: null,
      email: null,
      cep: null,
      endereco: null,
      cidade: null,
      uf: null,
      pais: null,
      procedencia: null,
      destino: null,
      anonimizadoEm: new Date(),
    })
    .where(eq(hospedes.id, id));
}
