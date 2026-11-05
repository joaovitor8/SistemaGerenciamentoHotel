// O que é: a lista de permissões, seus nomes na tela e os perfis iniciais.
// Onde é usado: acesso/service.ts, acesso/gestao.ts, src/ui/menu.ts e a tela de perfis.

// Todas as permissões que existem no sistema.
export const PERMISSOES = [
  "usuarios.gerenciar",
  "perfis.gerenciar",
  "auditoria.ver",
  "hotel.configurar",
  "hospedes.ver",
  "hospedes.editar",
  "hospedes.ver_documento",
  "hospedes.anonimizar",
  "quartos.ver",
  "quartos.configurar",
  "quartos.alterar_limpeza",
  "quartos.bloquear",
  "tarifas.ver",
  "tarifas.configurar",
  "reservas.ver",
  "reservas.criar",
  "reservas.editar",
  "reservas.cancelar",
  "reservas.ajustar_valor",
  "hospedagens.ver",
  "hospedagens.checkin",
  "hospedagens.checkout",
  "hospedagens.checkin_quarto_em_limpeza",
  "hospedagens.checkout_com_saldo",
  "contas.ver",
  "contas.lancar_extra",
  "contas.conceder_desconto",
  "pagamentos.registrar",
  "pagamentos.estornar",
  "parcelas.baixar",
  "comprovantes.emitir",
  "links.revogar",
  "caixa.ver",
  "caixa.operar",
  "caixa.fechar_qualquer",
  "despesas.gerenciar",
  "dashboard.ver",
  "relatorios.operacionais",
  "relatorios.financeiros",
] as const;

// Tipo que aceita apenas um código da lista acima.
export type Permissao = (typeof PERMISSOES)[number];

// Permissões que o perfil Gerente não recebe.
const SO_ADMINISTRADOR: readonly Permissao[] = [
  "usuarios.gerenciar",
  "perfis.gerenciar",
  "hotel.configurar",
];

// Nome e grupo de cada permissão, usados na tela de perfis.
export const GRUPOS_PERMISSOES: { grupo: string; itens: { codigo: Permissao; rotulo: string }[] }[] = [
  {
    grupo: "Administração",
    itens: [
      { codigo: "usuarios.gerenciar", rotulo: "Gerenciar usuários" },
      { codigo: "perfis.gerenciar", rotulo: "Gerenciar perfis" },
      { codigo: "auditoria.ver", rotulo: "Ver auditoria" },
      { codigo: "hotel.configurar", rotulo: "Alterar dados do hotel" },
    ],
  },
  {
    grupo: "Hóspedes",
    itens: [
      { codigo: "hospedes.ver", rotulo: "Ver hóspedes" },
      { codigo: "hospedes.editar", rotulo: "Cadastrar e editar hóspedes" },
      { codigo: "hospedes.ver_documento", rotulo: "Ver documento completo" },
      { codigo: "hospedes.anonimizar", rotulo: "Exportar e anonimizar hóspedes" },
    ],
  },
  {
    grupo: "Quartos e tarifas",
    itens: [
      { codigo: "quartos.ver", rotulo: "Ver quartos" },
      { codigo: "quartos.configurar", rotulo: "Cadastrar quartos e categorias" },
      { codigo: "quartos.alterar_limpeza", rotulo: "Alterar limpeza" },
      { codigo: "quartos.bloquear", rotulo: "Bloquear para manutenção" },
      { codigo: "tarifas.ver", rotulo: "Ver tarifas" },
      { codigo: "tarifas.configurar", rotulo: "Alterar tarifas e temporadas" },
    ],
  },
  {
    grupo: "Reservas",
    itens: [
      { codigo: "reservas.ver", rotulo: "Ver reservas" },
      { codigo: "reservas.criar", rotulo: "Criar reservas" },
      { codigo: "reservas.editar", rotulo: "Alterar reservas" },
      { codigo: "reservas.cancelar", rotulo: "Cancelar reservas" },
      { codigo: "reservas.ajustar_valor", rotulo: "Ajustar valor de diárias" },
    ],
  },
  {
    grupo: "Hospedagens",
    itens: [
      { codigo: "hospedagens.ver", rotulo: "Ver hospedagens" },
      { codigo: "hospedagens.checkin", rotulo: "Fazer check-in" },
      { codigo: "hospedagens.checkout", rotulo: "Fazer check-out" },
      { codigo: "hospedagens.checkin_quarto_em_limpeza", rotulo: "Check-in em quarto em limpeza" },
      { codigo: "hospedagens.checkout_com_saldo", rotulo: "Check-out com saldo pendente" },
    ],
  },
  {
    grupo: "Contas e pagamentos",
    itens: [
      { codigo: "contas.ver", rotulo: "Ver contas" },
      { codigo: "contas.lancar_extra", rotulo: "Lançar extras" },
      { codigo: "contas.conceder_desconto", rotulo: "Conceder descontos" },
      { codigo: "pagamentos.registrar", rotulo: "Registrar pagamentos" },
      { codigo: "pagamentos.estornar", rotulo: "Estornar pagamentos" },
      { codigo: "parcelas.baixar", rotulo: "Dar baixa em parcelas" },
      { codigo: "comprovantes.emitir", rotulo: "Emitir comprovantes" },
      { codigo: "links.revogar", rotulo: "Revogar link do hóspede" },
    ],
  },
  {
    grupo: "Caixa e despesas",
    itens: [
      { codigo: "caixa.ver", rotulo: "Ver caixa" },
      { codigo: "caixa.operar", rotulo: "Operar caixa" },
      { codigo: "caixa.fechar_qualquer", rotulo: "Fechar caixa de outra pessoa" },
      { codigo: "despesas.gerenciar", rotulo: "Gerenciar despesas" },
    ],
  },
  {
    grupo: "Visão geral",
    itens: [
      { codigo: "dashboard.ver", rotulo: "Ver dashboard" },
      { codigo: "relatorios.operacionais", rotulo: "Ver relatórios de ocupação e reservas" },
      { codigo: "relatorios.financeiros", rotulo: "Ver relatórios financeiros" },
    ],
  },
];

// Perfis criados na instalação do sistema.
export const PERFIS_INICIAIS: Record<string, { acessoTotal: boolean; permissoes: Permissao[] }> = {
  Administrador: { acessoTotal: true, permissoes: [] },
  Gerente: {
    acessoTotal: false,
    permissoes: PERMISSOES.filter((p) => !SO_ADMINISTRADOR.includes(p)),
  },
  Recepção: {
    acessoTotal: false,
    permissoes: [
      "hospedes.ver",
      "hospedes.editar",
      "hospedes.ver_documento",
      "quartos.ver",
      "tarifas.ver",
      "reservas.ver",
      "reservas.criar",
      "reservas.editar",
      "reservas.cancelar",
      "hospedagens.ver",
      "hospedagens.checkin",
      "hospedagens.checkout",
      "contas.ver",
      "contas.lancar_extra",
      "pagamentos.registrar",
      "comprovantes.emitir",
      "caixa.ver",
      "caixa.operar",
      "dashboard.ver",
    ],
  },
  Governança: {
    acessoTotal: false,
    permissoes: ["quartos.ver", "quartos.alterar_limpeza", "quartos.bloquear"],
  },
  Financeiro: {
    acessoTotal: false,
    permissoes: [
      "hospedes.ver",
      "reservas.ver",
      "contas.ver",
      "pagamentos.registrar",
      "pagamentos.estornar",
      "parcelas.baixar",
      "comprovantes.emitir",
      "caixa.ver",
      "caixa.operar",
      "caixa.fechar_qualquer",
      "despesas.gerenciar",
      "dashboard.ver",
      "relatorios.financeiros",
    ],
  },
};
