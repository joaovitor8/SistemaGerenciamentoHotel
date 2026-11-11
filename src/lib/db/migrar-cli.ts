// O que é: script de terminal que atualiza a estrutura do banco.
// Onde é usado: comando "npm run db:migrar" e inicialização do app em infra/docker-compose.prod.yml.

import "dotenv/config";
import { aplicarMigracoes } from "./migrar";

aplicarMigracoes(process.env.DATABASE_URL!)
  .then(() => console.log("Migrations aplicadas"))
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  });
