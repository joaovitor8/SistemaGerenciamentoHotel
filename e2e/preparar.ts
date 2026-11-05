import { aplicarMigracoes } from "../src/db/migrar";
import { limparBanco } from "../src/test/db";

export default async function preparar() {
  await aplicarMigracoes(process.env.DATABASE_URL_TESTE!);
  await limparBanco();
}
