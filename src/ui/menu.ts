// O que é: a lista de itens do menu.
// Onde é usado: src/app/(painel)/layout.tsx e a página inicial do painel.

import type { Permissao } from "@/modules/acesso/permissoes";

// Um link do menu.
export type ItemMenu = { rota: string; titulo: string; grupo: string };

// Basta uma das permissões da lista para o item aparecer.
const ITENS: (ItemMenu & { permissao: Permissao | Permissao[] })[] = [
  { rota: "/mapa", titulo: "Mapa", grupo: "Recepção", permissao: "reservas.ver" },
  { rota: "/quartos", titulo: "Quartos", grupo: "Recepção", permissao: "quartos.ver" },
  { rota: "/reservas", titulo: "Reservas", grupo: "Recepção", permissao: "reservas.ver" },
  { rota: "/hospedagens", titulo: "Hospedagens", grupo: "Recepção", permissao: "hospedagens.ver" },
  { rota: "/hospedes", titulo: "Hóspedes", grupo: "Recepção", permissao: "hospedes.ver" },
  { rota: "/financeiro/caixa", titulo: "Caixa", grupo: "Financeiro", permissao: "caixa.ver" },
  { rota: "/financeiro/despesas", titulo: "Despesas", grupo: "Financeiro", permissao: "despesas.gerenciar" },
  { rota: "/financeiro/parcelas", titulo: "Parcelas", grupo: "Financeiro", permissao: ["parcelas.baixar", "relatorios.financeiros"] },
  { rota: "/relatorios", titulo: "Relatórios", grupo: "Gestão", permissao: ["relatorios.operacionais", "relatorios.financeiros"] },
  { rota: "/admin/categorias", titulo: "Categorias", grupo: "Cadastros", permissao: "quartos.configurar" },
  { rota: "/admin/quartos", titulo: "Cadastro de quartos", grupo: "Cadastros", permissao: "quartos.configurar" },
  { rota: "/admin/tarifas", titulo: "Tarifas", grupo: "Cadastros", permissao: "tarifas.ver" },
  { rota: "/admin/usuarios", titulo: "Usuários", grupo: "Administração", permissao: "usuarios.gerenciar" },
  { rota: "/admin/perfis", titulo: "Perfis", grupo: "Administração", permissao: "perfis.gerenciar" },
  { rota: "/admin/hotel", titulo: "Dados do hotel", grupo: "Administração", permissao: "hotel.configurar" },
  { rota: "/admin/auditoria", titulo: "Auditoria", grupo: "Administração", permissao: "auditoria.ver" },
  { rota: "/admin/lgpd", titulo: "LGPD", grupo: "Administração", permissao: "hospedes.anonimizar" },
];

// Devolve só os itens que a pessoa tem permissão para ver.
export function itensDoMenu(permissoes: ReadonlySet<Permissao>): ItemMenu[] {
  return ITENS.filter((i) => [i.permissao].flat().some((p) => permissoes.has(p))).map(({ rota, titulo, grupo }) => ({
    rota,
    titulo,
    grupo,
  }));
}
