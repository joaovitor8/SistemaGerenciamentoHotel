import "dotenv/config";
import { aplicarMigracoes } from "./migrar";

aplicarMigracoes(process.env.DATABASE_URL!)
  .then(() => console.log("Migrations aplicadas"))
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  });
