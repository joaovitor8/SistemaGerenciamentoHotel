import { instalarFiltroDeLog } from "@/lib/log";

export function register() {
  instalarFiltroDeLog(console);
}
