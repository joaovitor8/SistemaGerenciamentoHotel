// O que é: recria os dados da demonstração pública: apaga tudo o que os visitantes mexeram e semeia de novo.
// Onde é usado: "npm run demo:resetar" (uma vez) e "npm run demo:resetar -- --agendar" (fica rodando e recria
// todo dia às 04:00 de Brasília). Só roda com DEMO=1. Perfis e administradores ficam intactos.

import "dotenv/config";
import { CONTAS_DEMO, modoDemo } from "@/lib/demo";
import { usuarios } from "@/modules/acesso/schema";
import { contadores } from "@/modules/cobranca/schema";
import { reservas } from "@/modules/reservas/schema";
import { MARCA_DADOS_DEMO, semear } from "./dados-homologacao";
import { db } from "./index";

// Coleções que sobrevivem à recriação: o acesso (perfis e usuários reais) e os dados do hotel (o seed regrava).
const MANTIDAS = ["perfis", "perfil_permissoes", "usuarios", "hotel"];

// Apaga os dados de negócio e as contas de demonstração, e semeia tudo de novo.
export async function resetarDemo(): Promise<void> {
  if (!modoDemo()) throw new Error("A recriação só roda com DEMO=1: ela apaga reservas, contas e caixa.");
  // Segunda trava: só apaga um banco criado pelo seed (ou ainda vazio). Um hotel de verdade nunca tem a marca.
  const marca = await db.colecao(contadores).buscar((c) => c.nome === MARCA_DADOS_DEMO);
  if (!marca && (await db.colecao(reservas).buscar(() => true)))
    throw new Error("Este banco não tem a marca dos dados de demonstração. Nada foi apagado.");
  const emails = new Set<string>(CONTAS_DEMO.map((c) => c.email));
  await db.transacao(async (tx) => {
    await db.esvaziar(MANTIDAS);
    await tx.colecao(usuarios).remover((u) => emails.has(u.email));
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
