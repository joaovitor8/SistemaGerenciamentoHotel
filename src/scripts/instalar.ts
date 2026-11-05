// O que é: script que cria os perfis e o primeiro administrador.
// Onde é usado: comando "npm run instalar" e, em produção, dist-scripts/scripts/instalar.cjs.

import "dotenv/config";
import { instalar } from "@/modules/acesso/service";

const { ADMIN_NOME, ADMIN_EMAIL, ADMIN_SENHA } = process.env;
if (!ADMIN_NOME || !ADMIN_EMAIL || !ADMIN_SENHA) {
  console.error("Defina ADMIN_NOME, ADMIN_EMAIL e ADMIN_SENHA.");
  process.exit(1);
}

instalar({ nome: ADMIN_NOME, email: ADMIN_EMAIL, senha: ADMIN_SENHA })
  .then(() => {
    console.log("Instalação concluída");
    process.exit(0);
  })
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  });
