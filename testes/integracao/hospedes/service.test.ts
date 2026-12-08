// O que é: testes do cadastro de hóspedes.
// Onde é usado: "npm run test:int".

import { beforeEach, describe, expect, it } from "vitest";
import { ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/lib/erros";
import {
  atualizarHospede,
  buscarHospedes,
  criarHospede,
  hospedeTemDocumento,
  obterHospede,
  verDocumentoCompleto,
} from "@/modules/hospedes/service";
import { db } from "@/lib/db";
import { ultimaAuditoria } from "@testes/apoio/ajudantes";
import { limparBanco } from "@testes/apoio/db";
import { atorCom, novoHospede } from "@testes/apoio/fabricas";

const a = atorCom("hospedes.ver", "hospedes.editar", "hospedes.ver_documento");

beforeEach(limparBanco);

describe("criarHospede", () => {
  it("grava o CPF sem pontuação e devolve mascarado", async () => {
    const h = await criarHospede(a, { nome: "João Silva", nacionalidade: "BR", cpf: "529.982.247-25" });
    expect(h.cpf).toBe("***.982.247-**");
    expect(h.nome).toBe("João Silva");
  });

  it("recusa CPF repetido com link para o cadastro existente", async () => {
    const h = await criarHospede(a, { nome: "João Silva", nacionalidade: "BR", cpf: "529.982.247-25" });
    await expect(
      criarHospede(a, { nome: "Outro", nacionalidade: "BR", cpf: "52998224725" }),
    ).rejects.toMatchObject({ codigo: "CPF_DUPLICADO", link: `/hospedes/${h.id}` });
  });

  it("recusa CPF inválido, nome vazio, e-mail e UF inválidos", async () => {
    for (const dados of [
      { nome: "X", nacionalidade: "BR", cpf: "111.111.111-11" },
      { nome: "  ", nacionalidade: "BR" },
      { nome: "X", nacionalidade: "BR", email: "sem-arroba" },
      { nome: "X", nacionalidade: "BR", uf: "São Paulo" },
      { nome: "X", nacionalidade: "BR", nascimento: "2999-01-01" },
    ])
      await expect(criarHospede(a, dados)).rejects.toBeInstanceOf(ErroValidacao);
  });

  it("aceita estrangeiro só com passaporte e cadastro sem documento", async () => {
    const ann = await criarHospede(a, { nome: "Ann", nacionalidade: "US", passaporte: "ab123456" });
    expect(ann.passaporte).toBe("****3456");
    expect(ann.cpf).toBeNull();
    const semDoc = await criarHospede(a, { nome: "Por telefone", nacionalidade: "BR" });
    expect(await hospedeTemDocumento(db, semDoc.id)).toBe(false);
    expect(await hospedeTemDocumento(db, ann.id)).toBe(true);
  });

  it("exige permissão de edição", async () => {
    await expect(
      criarHospede(atorCom("hospedes.ver"), { nome: "X", nacionalidade: "BR" }),
    ).rejects.toBeInstanceOf(ErroPermissao);
  });
});

describe("atualizarHospede", () => {
  it("altera os dados e mantém o CPF quando ele vem vazio", async () => {
    const h = await novoHospede({ cpf: "52998224725" });
    await atualizarHospede(a, h.id, { nome: "Novo Nome", nacionalidade: "BR", cpf: "", telefone: "11999990000" });
    const depois = await obterHospede(a, h.id);
    expect(depois).toMatchObject({ nome: "Novo Nome", telefone: "11999990000", cpf: "***.982.247-**" });
  });

  it("recusa trocar para um CPF que já é de outro hóspede", async () => {
    const dono = await novoHospede({ cpf: "52998224725" });
    const outro = await novoHospede();
    await expect(
      atualizarHospede(a, outro.id, { nome: "X", nacionalidade: "BR", cpf: "529.982.247-25" }),
    ).rejects.toMatchObject({ codigo: "CPF_DUPLICADO", link: `/hospedes/${dono.id}` });
  });
});

describe("obterHospede", () => {
  it("lança não encontrado para id inexistente ou inválido", async () => {
    await expect(obterHospede(a, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(
      ErroNaoEncontrado,
    );
    await expect(obterHospede(a, "abc")).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });
});

describe("buscarHospedes", () => {
  it("encontra por nome sem acento e por CPF sem pontuação", async () => {
    const h = await novoHospede({ nome: "João Silva", cpf: "52998224725" });
    await novoHospede({ nome: "Maria Souza" });
    expect((await buscarHospedes(a, { termo: "joao", pagina: 1 })).itens.map((i) => i.id)).toEqual([h.id]);
    expect((await buscarHospedes(a, { termo: "529.982", pagina: 1 })).itens[0].id).toBe(h.id);
    expect((await buscarHospedes(a, { termo: "52998224725", pagina: 1 })).itens[0].id).toBe(h.id);
  });

  it("busca sem acento e sem maiúsculas", async () => {
    const h = await novoHospede({ nome: "João Ávila" });
    expect((await buscarHospedes(a, { termo: "joao avila", pagina: 1 })).itens.map((i) => i.id)).toEqual([h.id]);
    expect((await buscarHospedes(a, { termo: "ÁVILA", pagina: 1 })).itens.map((i) => i.id)).toEqual([h.id]);
  });

  it("lista todos em ordem alfabética quando não há termo", async () => {
    await novoHospede({ nome: "Bruno" });
    await novoHospede({ nome: "Ana" });
    const r = await buscarHospedes(a, { termo: "", pagina: 1 });
    expect(r.total).toBe(2);
    expect(r.itens.map((i) => i.nome)).toEqual(["Ana", "Bruno"]);
  });
});

describe("verDocumentoCompleto", () => {
  it("mostra o documento e registra na auditoria", async () => {
    const h = await novoHospede({ cpf: "52998224725" });
    expect((await verDocumentoCompleto(a, h.id)).cpf).toBe("52998224725");
    expect(await ultimaAuditoria()).toMatchObject({ acao: "hospede.ver_documento", entidadeId: h.id });
    expect(JSON.stringify(await ultimaAuditoria())).not.toContain("52998224725");
  });

  it("exige a permissão própria", async () => {
    const h = await novoHospede({ cpf: "52998224725" });
    await expect(verDocumentoCompleto(atorCom("hospedes.ver"), h.id)).rejects.toBeInstanceOf(
      ErroPermissao,
    );
  });
});

describe("busca sem a permissão de ver documento", () => {
  const financeiro = atorCom("hospedes.ver");

  it("não encontra por pedaço do CPF ou do passaporte", async () => {
    await novoHospede({ nome: "Com CPF", cpf: "52998224725" });
    await novoHospede({ nome: "Com passaporte", nacionalidade: "US", passaporte: "AB123456" });
    expect((await buscarHospedes(financeiro, { termo: "982247", pagina: 1 })).total).toBe(0);
    expect((await buscarHospedes(financeiro, { termo: "3456", pagina: 1 })).total).toBe(0);
  });

  it("encontra pelo documento completo", async () => {
    const h = await novoHospede({ nome: "Com CPF", cpf: "52998224725" });
    const p = await novoHospede({ nome: "Com passaporte", nacionalidade: "US", passaporte: "AB123456" });
    expect((await buscarHospedes(financeiro, { termo: "529.982.247-25", pagina: 1 })).itens[0].id).toBe(h.id);
    expect((await buscarHospedes(financeiro, { termo: "ab123456", pagina: 1 })).itens[0].id).toBe(p.id);
  });
});

describe("casos extras", () => {
  it("duas criações simultâneas com o mesmo CPF: uma passa e a outra recebe o link", async () => {
    const r = await Promise.allSettled([
      criarHospede(a, { nome: "Um", nacionalidade: "BR", cpf: "52998224725" }),
      criarHospede(a, { nome: "Dois", nacionalidade: "BR", cpf: "529.982.247-25" }),
    ]);
    const ok = r.filter((x) => x.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>[];
    expect(ok).toHaveLength(1);
    const recusa = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(recusa.reason).toMatchObject({ codigo: "CPF_DUPLICADO", link: `/hospedes/${ok[0].value.id}` });
  });

  it("busca com % _ e barra invertida não casa com tudo", async () => {
    const nome = String.raw`100% Silva_x\y`;
    await novoHospede({ nome: "Ana" });
    await novoHospede({ nome });
    for (const termo of ["%", "_", "\\"])
      expect((await buscarHospedes(a, { termo, pagina: 1 })).itens.map((i) => i.nome)).toEqual([nome]);
  });

  it("exige permissão em cada operação", async () => {
    const h = await novoHospede();
    const sem = atorCom();
    for (const chamada of [
      () => atualizarHospede(sem, h.id, { nome: "X", nacionalidade: "BR" }),
      () => obterHospede(sem, h.id),
      () => buscarHospedes(sem, { termo: "", pagina: 1 }),
    ])
      await expect(chamada()).rejects.toBeInstanceOf(ErroPermissao);
  });
});
