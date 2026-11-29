// O que é: o modo demonstração (DEMO=1 no .env): as contas de demonstração, uma por perfil.
// Onde é usado: login (entrar sem senha), troca de senha (bloqueada nessas contas), faixa de aviso e o seed.

export const CONTAS_DEMO = [
  { perfil: "Gerente", nome: "Marina Duarte", email: "gerente@demo.local" },
  { perfil: "Recepção", nome: "Tiago Ramos", email: "recepcao@demo.local" },
  { perfil: "Governança", nome: "Dona Lúcia Pereira", email: "governanca@demo.local" },
  { perfil: "Financeiro", nome: "Rafael Moura", email: "financeiro@demo.local" },
] as const;

// Diz se o sistema está no ar como demonstração pública.
export function modoDemo(): boolean {
  return process.env.DEMO === "1";
}

// Diz se o e-mail é de uma das contas de demonstração.
export function ehContaDemo(email: string): boolean {
  return CONTAS_DEMO.some((c) => c.email === email.trim().toLowerCase());
}

// Permissões que as contas de demonstração perdem: estragariam a vitrine para os outros visitantes até a recriação.
export const BLOQUEADAS_NA_DEMO = [
  "hospedes.anonimizar",
  "quartos.configurar",
  "tarifas.configurar",
  "caixa.fechar_qualquer",
] as const;
