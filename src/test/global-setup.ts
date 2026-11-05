import { aplicarMigracoes } from "../db/migrar";

export default async function setup() {
  await aplicarMigracoes(process.env.DATABASE_URL_TESTE!);
}
