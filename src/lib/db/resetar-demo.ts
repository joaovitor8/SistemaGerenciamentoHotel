// O que é: recria os dados da demonstração pública: apaga tudo o que os visitantes mexeram e semeia de novo.
// Onde é usado: serviço "demo" de infra/docker-compose.prod.yml (todo dia às 04:00 de Brasília) e
// "npm run demo:resetar". Só roda com DEMO=1. Perfis, administradores e as migrations ficam intactos.

import "dotenv/config";
import { count, eq, inArray, sql } from "drizzle-orm";
import { CONTAS_DEMO, modoDemo } from "@/lib/demo";
import { usuarios } from "@/modules/acesso/schema";
import { contadores } from "@/modules/cobranca/schema";
import { reservas } from "@/modules/reservas/schema";
import { MARCA_DADOS_DEMO, semear } from "./dados-homologacao";
import { db } from "./index";

// Tabelas que sobrevivem à recriação: o acesso (perfis e usuários reais) e os dados do hotel (o seed regrava).
const MANTIDAS = ["perfis", "perfil_permissoes", "usuarios", "hotel"];

// Apaga os dados de negócio e as contas de demonstração, e semeia tudo de novo.
export async function resetarDemo(): Promise<void> {
  if (!modoDemo()) throw new Error("A recriação só roda com DEMO=1: ela apaga reservas, contas e caixa.");
  // Segunda trava: só apaga um banco criado pelo seed (ou ainda vazio). Um hotel de verdade nunca tem a marca.
  const [marca] = await db.select().from(contadores).where(eq(contadores.nome, MARCA_DADOS_DEMO));
  const [{ total }] = await db.select({ total: count() }).from(reservas);
  if (!marca && total > 0)
    throw new Error("Este banco não tem a marca dos dados de demonstração. Nada foi apagado.");
  const tabelas = await db.execute<{ nome: string }>(
    sql`select tablename as nome from pg_tables where schemaname = 'public'`,
  );
  const apagar = tabelas.map((t) => `"${t.nome}"`).filter((t) => !MANTIDAS.includes(t.slice(1, -1)));
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(`truncate ${apagar.join(", ")} restart identity`));
    await tx.delete(usuarios).where(inArray(usuarios.email, CONTAS_DEMO.map((c) => c.email)));
  });
  await semear();
}

// Fica rodando e recria os dados todo dia às 04:00 de Brasília.
function agendar() {
  let ultimoDia = "";
  console.log("Recriação da demonstração agendada para 04:00 (America/Sao_Paulo).");
  setInterval(() => {
    const agora = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }); // "AAAA-MM-DD HH:MM:SS"
    if (agora.slice(11, 16) !== "04:00" || agora.slice(0, 10) === ultimoDia) return;
    ultimoDia = agora.slice(0, 10);
    resetarDemo()
      .then(() => console.log(`${agora} dados da demonstração recriados.`))
      .catch((erro) => console.error(`${agora} falha ao recriar a demonstração:`, erro));
  }, 30_000);
}

// Como comando: "--agendar" fica rodando; sem argumento, recria uma vez e sai.
if (typeof require !== "undefined" && require.main === module) {
  if (process.argv.includes("--agendar")) agendar();
  else
    resetarDemo()
      .then(() => {
        console.log("Dados da demonstração recriados.");
        process.exit(0);
      })
      .catch((erro) => {
        console.error(erro instanceof Error ? erro.message : erro);
        process.exit(1);
      });
}
