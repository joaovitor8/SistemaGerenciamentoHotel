// O que é: imprime os totais do banco num período, para comparar antes e depois de uma restauração.
// Onde é usado: "npm run conferir:totais -- --de AAAA-MM-DD --ate AAAA-MM-DD", dist-scripts/conferir-totais.cjs
// e infra/backup/teste-restauracao.sh. Com ADMIN_EMAIL e ADMIN_SENHA definidos, confere também o login.

import "dotenv/config";
import { parseArgs } from "node:util";
import { formatarBRL } from "@/lib/dinheiro";
import { autenticar, type Ator } from "@/modules/acesso/service";
import { relatorioMovimentacoes, relatorioOcupacao, relatorioReservas, relatorioTurnos } from "@/modules/relatorios/service";

async function conferir() {
  const { values } = parseArgs({ options: { de: { type: "string" }, ate: { type: "string" } } });
  if (!values.de || !values.ate) throw new Error("Use: conferir:totais -- --de AAAA-MM-DD --ate AAAA-MM-DD");
  const periodo = { de: values.de, ate: values.ate };
  // Só leitura: um ator interno com as permissões de relatório basta.
  const ator: Ator = {
    usuarioId: "00000000-0000-0000-0000-000000000000",
    nome: "Conferência",
    permissoes: new Set(["relatorios.operacionais", "relatorios.financeiros"]),
  };
  const [reservas, ocupacao, mov, turnos] = await Promise.all([
    relatorioReservas(ator, periodo),
    relatorioOcupacao(ator, periodo),
    relatorioMovimentacoes(ator, periodo),
    relatorioTurnos(ator, periodo),
  ]);
  const linhas = [
    `periodo: ${periodo.de} a ${periodo.ate}`,
    `reservas: ${reservas.length}`,
    `diarias das reservas: ${formatarBRL(reservas.reduce((s, r) => s + r.total, 0))}`,
    `noites vendidas: ${ocupacao.noitesVendidas}`,
    `recebido (entradas): ${formatarBRL(mov.totalEntradas)}`,
    `despesas pagas: ${formatarBRL(mov.totalSaidas)}`,
    `saldo: ${formatarBRL(mov.saldo)}`,
    `turnos fechados: ${turnos.length}`,
  ];
  const { ADMIN_EMAIL, ADMIN_SENHA } = process.env;
  if (ADMIN_EMAIL && ADMIN_SENHA) {
    await autenticar(ADMIN_EMAIL, ADMIN_SENHA);
    linhas.push("login do administrador: ok");
  }
  console.log(linhas.join("\n"));
}

conferir()
  .then(() => process.exit(0))
  .catch((erro) => {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exit(1);
  });
