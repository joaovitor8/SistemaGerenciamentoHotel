// O que é: testes do catálogo de permissões e dos perfis.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { ErroPermissao } from "@/lib/erros";
import { atorCom } from "@testes/apoio/fabricas";
import { GRUPOS_PERMISSOES, PERFIS_INICIAIS, PERMISSOES } from "@/modules/acesso/permissoes";
import { exigirPermissao } from "@/modules/acesso/service";

describe("catálogo e perfis", () => {
  it("só o administrador tem acesso total", () => {
    expect(PERFIS_INICIAIS["Administrador"].acessoTotal).toBe(true);
    expect(PERFIS_INICIAIS["Gerente"].acessoTotal).toBe(false);
  });

  it("todo perfil usa códigos do catálogo", () => {
    for (const p of Object.values(PERFIS_INICIAIS))
      for (const c of p.permissoes) expect(PERMISSOES).toContain(c);
  });

  it("gerente não administra acesso nem o hotel", () => {
    const g = PERFIS_INICIAIS["Gerente"].permissoes;
    expect(g).not.toContain("usuarios.gerenciar");
    expect(g).not.toContain("perfis.gerenciar");
    expect(g).not.toContain("hotel.configurar");
    expect(g).toContain("pagamentos.estornar");
    expect(g).toContain("auditoria.ver");
  });

  it("governança só cuida de quartos", () => {
    expect([...PERFIS_INICIAIS["Governança"].permissoes].sort()).toEqual([
      "quartos.alterar_limpeza",
      "quartos.bloquear",
      "quartos.ver",
    ]);
  });

  it("recepção não estorna nem vê relatórios", () => {
    const r = PERFIS_INICIAIS["Recepção"].permissoes;
    expect(r).toContain("hospedagens.checkin");
    expect(r).not.toContain("pagamentos.estornar");
    expect(r).not.toContain("relatorios.financeiros");
  });

  it("financeiro baixa parcelas e não faz check-in", () => {
    const f = PERFIS_INICIAIS["Financeiro"].permissoes;
    expect(f).toContain("parcelas.baixar");
    expect(f).not.toContain("hospedagens.checkin");
  });
});

describe("rótulos das permissões", () => {
  it("cobrem o catálogo inteiro, sem repetir", () => {
    const codigos = GRUPOS_PERMISSOES.flatMap((g) => g.itens.map((i) => i.codigo));
    expect([...codigos].sort()).toEqual([...PERMISSOES].sort());
  });
});

describe("exigirPermissao", () => {
  it("lança sem a permissão e passa com ela", () => {
    expect(() => exigirPermissao(atorCom(), "reservas.criar")).toThrow(ErroPermissao);
    expect(() => exigirPermissao(atorCom("reservas.criar"), "reservas.criar")).not.toThrow();
  });
});
