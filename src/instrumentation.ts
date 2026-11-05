// O que é: código executado uma vez quando o servidor inicia.
// Onde é usado: o próprio Next.js carrega este arquivo automaticamente.

import { instalarFiltroDeLog } from "@/lib/log";

// Liga o filtro que tira dados pessoais do log.
export function register() {
  instalarFiltroDeLog(console);
}
