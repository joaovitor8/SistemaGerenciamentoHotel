// O que é: comando que preenche um banco NOVO com os dados fictícios de dados-homologacao.ts.
// Onde é usado: "npm run seed:homologacao".

import "dotenv/config";
import { semear } from "./dados-homologacao";

semear()
  .then(() => {
    console.log("Dados de homologação criados.");
    process.exit(0);
  })
  .catch((erro) => {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exit(1);
  });
