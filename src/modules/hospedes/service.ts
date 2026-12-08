// O que é: cadastro, busca e consulta de documentos de hóspedes.
// Onde é usado: telas em src/app/(painel)/hospedes. Nas próximas fases, também em reservas.

import { z } from "zod";
import { normalizarBusca } from "@/lib/busca";
import { db, ErroUnico, type Db, type DocDe } from "@/lib/db";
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
export type Hospede = Omit<DocDe<typeof hospedes>, "cpf" | "passaporte"> & {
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
function paraTela(linha: DocDe<typeof hospedes>): Hospede {
  return {
    ...linha,
    cpf: linha.cpf && mascararDocumento(linha.cpf),
    passaporte: linha.passaporte && mascararDocumento(linha.passaporte),
  };
}

// Lança CPF_DUPLICADO se outro hóspede já usa o CPF.
async function garantirCPFLivre(tx: Db, cpf: string | null, ignorarId?: string): Promise<void> {
  if (!cpf) return;
  const dono = await tx.colecao(hospedes).buscar((h) => h.cpf === cpf && h.id !== ignorarId);
  if (dono)
    throw new ErroNegocio(
      "CPF_DUPLICADO",
      "Já existe um hóspede com este CPF.",
      `/hospedes/${dono.id}`,
    );
}

// Diz se o erro foi de valor repetido.
function ehUnicidade(erro: unknown): boolean {
  return erro instanceof ErroUnico;
}

// Busca a linha completa do hóspede, ou lança ErroNaoEncontrado.
async function linhaDoHospede(tx: Db, id: string) {
  if (!z.uuid().safeParse(id).success) throw new ErroNaoEncontrado("Hóspede");
  const linha = await tx.colecao(hospedes).buscar(id);
  if (!linha) throw new ErroNaoEncontrado("Hóspede");
  return linha;
}

// Cadastra um hóspede. O documento é opcional e o CPF não pode se repetir.
export async function criarHospede(ator: Ator, dados: DadosHospede): Promise<Hospede> {
  exigirPermissao(ator, "hospedes.editar");
  const valores = validar(esquemaHospede, dados);
  try {
    return await db.transacao(async (tx) => {
      await garantirCPFLivre(tx, valores.cpf);
      return paraTela(await tx.colecao(hospedes).inserir(valores));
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
    await db.transacao(async (tx) => {
      await garantirCPFLivre(tx, mudancas.cpf, id);
      await tx.colecao(hospedes).atualizar(id, mudancas);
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
  const padrao = normalizarBusca(texto);
  const digitos = normalizarCPF(texto);
  const pareceCPF = digitos.length >= 3 && /^[\d.\-\s]+$/.test(texto);
  // Sem a permissão de ver documento, só o documento completo encontra o hóspede.
  // A busca por pedaços permitiria descobrir o número inteiro aos poucos.
  const documentoParcial = ator.permissoes.has("hospedes.ver_documento");
  const encontra = (h: DocDe<typeof hospedes>) =>
    !texto ||
    normalizarBusca(h.nome).includes(padrao) ||
    (documentoParcial
      ? h.passaporte !== null && normalizarBusca(h.passaporte).includes(padrao)
      : h.passaporte === texto.toUpperCase()) ||
    (pareceCPF && (documentoParcial ? (h.cpf ?? "").includes(digitos) : h.cpf === digitos));
  const todas = (await db.colecao(hospedes).listar(encontra)).sort((a, b) =>
    normalizarBusca(a.nome).localeCompare(normalizarBusca(b.nome), "pt-BR"),
  );
  const inicio = (Math.max(1, Math.floor(filtro.pagina)) - 1) * HOSPEDES_POR_PAGINA;
  return { itens: todas.slice(inicio, inicio + HOSPEDES_POR_PAGINA).map(paraTela), total: todas.length };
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

// Cadastro completo, com documento. Usado pela LGPD (exportar e anonimizar), dentro da transação dela.
export async function travarHospede(tx: Db, id: string) {
  return linhaDoHospede(tx, id);
}

// Hóspedes ainda não anonimizados, com a data do cadastro. Usado pela lista de elegíveis da LGPD.
export async function hospedesNaoAnonimizados(tx: Db) {
  return (await tx.colecao(hospedes).listar((h) => h.anonimizadoEm === null)).map(({ id, nome, criadoEm }) => ({
    id,
    nome,
    criadoEm,
  }));
}

// Troca os dados pessoais por "Hóspede anonimizado" e vazios. Chamado pela LGPD, na transação dela.
export async function apagarDadosPessoais(tx: Db, id: string): Promise<void> {
  await tx.colecao(hospedes).atualizar(id, {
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
  });
}
