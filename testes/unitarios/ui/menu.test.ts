// O que é: testes do filtro do menu por permissão.
// Onde é usado: "npm run test:unit".

import { describe, expect, it } from "vitest";
import { PERMISSOES } from "@/modules/acesso/permissoes";
import { itensDoMenu } from "@/ui/menu";

describe("itensDoMenu", () => {
  it("mostra só o que a permissão libera", () => {
    expect(itensDoMenu(new Set(["auditoria.ver"])).map((i) => i.rota)).toEqual(["/admin/auditoria"]);
    expect(itensDoMenu(new Set())).toEqual([]);
  });

  it("administrador vê a administração completa", () => {
    const rotas = itensDoMenu(new Set(PERMISSOES)).map((i) => i.rota);
    expect(rotas).toEqual(
      expect.arrayContaining(["/admin/usuarios", "/admin/perfis", "/admin/hotel", "/admin/auditoria"]),
    );
  });
});
