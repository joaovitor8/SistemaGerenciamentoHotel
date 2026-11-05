import type { z } from "zod";
import { ErroValidacao } from "./erros";

export function validar<S extends z.ZodType>(esquema: S, dados: unknown): z.output<S> {
  const r = esquema.safeParse(dados);
  if (r.success) return r.data;
  const campos: Record<string, string> = {};
  for (const problema of r.error.issues) {
    const campo = problema.path.join(".") || "geral";
    campos[campo] ??= problema.message;
  }
  throw new ErroValidacao(campos);
}
