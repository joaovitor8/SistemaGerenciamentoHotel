// O que é: preenche um banco NOVO com dados fictícios: hotel, usuários, quartos, tarifas, hóspedes,
// reservas em todas as situações, contas, caixa, despesas, parcelas e comprovantes.
// Onde é usado: seed-homologacao.ts ("npm run seed:homologacao") e resetar-demo.ts (recriação diária do modo
// demonstração). Precisa de "npm run instalar" antes. Em produção só roda com HOMOLOGACAO=1 ou DEMO=1.
//
// Usuários de demonstração (um por perfil, lista em src/lib/demo.ts), todos com a senha "senha-demo-2026".
// Com DEMO=1 eles também entram sem senha, pelos botões da tela de login. Só para dados fictícios.
//
// O sistema não cria reservas no passado. Para ter histórico, o seed cria pelo serviço com data de hoje e
// depois desloca as datas para trás (deslocarReserva), mantendo reserva, noites, ocupação e pagamentos juntos.

import { adicionarDias, hojeBrasil, type DataISO } from "@/lib/datas";
import { CONTAS_DEMO } from "@/lib/demo";
import { criarUsuario } from "@/modules/acesso/gestao";
import { PERMISSOES } from "@/modules/acesso/permissoes";
import { perfis, usuarios } from "@/modules/acesso/schema";
import { gerarHashSenha } from "@/modules/acesso/senha";
import type { Ator } from "@/modules/acesso/service";
import { criarDespesa, salvarCategoriaDespesa } from "@/modules/caixa/despesas";
import { abrirTurno, fecharTurno, registrarReforco, registrarSangria, turnoAberto } from "@/modules/caixa/service";
import { emitirComprovante } from "@/modules/cobranca/comprovantes";
import { baixarParcelas, estornarPagamento, registrarPagamento, type FormaPagamento } from "@/modules/cobranca/pagamentos";
import { caixaMovimentos, caixaTurnos } from "@/modules/caixa/schema";
import { comprovantes, contaLancamentos, contadores, parcelas, pagamentos } from "@/modules/cobranca/schema";
import { hospedagens } from "@/modules/hospedagens/schema";
import { concederDesconto, lancarExtra } from "@/modules/cobranca/service";
import { fazerCheckin, fazerCheckout, type Acompanhante } from "@/modules/hospedagens/service";
import { criarHospede, type DadosHospede } from "@/modules/hospedes/service";
import { obterHotel, salvarHotel } from "@/modules/hotel/service";
import { quartos } from "@/modules/quartos/schema";
import { marcarLimpo, marcarSujo, salvarCategoria, salvarQuarto } from "@/modules/quartos/service";
import { alocacoes, reservaNoites, reservas } from "@/modules/reservas/schema";
import type { Reserva } from "@/modules/reservas/service";
import { cancelarReserva, criarBloqueio, criarReserva, marcarNaoCompareceu } from "@/modules/reservas/service";
import { salvarTemporada } from "@/modules/tarifas/service";
import { db } from "./index";

const SENHA_DEMO = "senha-demo-2026";
export const MARCA_DADOS_DEMO = "dados_demonstracao";

// CPF válido a partir de 9 dígitos (calcula os dois dígitos verificadores). Só para dados fictícios.
function cpfDe(base: string): string {
  const d = base.split("").map(Number);
  for (const tamanho of [9, 10]) {
    const soma = d.slice(0, tamanho).reduce((s, n, i) => s + n * (tamanho + 1 - i), 0);
    d.push(((soma * 10) % 11) % 10);
  }
  return d.join("");
}

const DIA_MS = 86_400_000;

// Leva uma reserva (e tudo que pende dela) "dias" para trás ou para frente no calendário.
async function deslocarReserva(reservaId: string, dias: number) {
  const mais = (d: Date) => new Date(d.getTime() + dias * DIA_MS);
  await db.transacao(async (tx) => {
    const r = (await tx.colecao(reservas).buscar(reservaId))!;
    await tx.colecao(reservas).atualizar(reservaId, {
      entrada: adicionarDias(r.entrada, dias),
      saida: adicionarDias(r.saida, dias),
      encerradaEm: r.encerradaEm && mais(r.encerradaEm),
      criadaEm: mais(r.criadaEm),
    });
    const a = (await tx.colecao(alocacoes).buscar(r.alocacaoId))!;
    await tx.colecao(alocacoes).atualizar(a.id, { entrada: adicionarDias(a.entrada, dias), saida: adicionarDias(a.saida, dias) });
    // Remove e grava de novo para a chave (reserva, data) não colidir no meio da troca.
    for (const n of await tx.colecao(reservaNoites).remover((n) => n.reservaId === reservaId))
      await tx.colecao(reservaNoites).inserir({ ...n, data: adicionarDias(n.data, dias) });
    for (const h of await tx.colecao(hospedagens).listar((h) => h.reservaId === reservaId))
      await tx.colecao(hospedagens).atualizar(h.id, { checkinEm: mais(h.checkinEm), checkoutEm: h.checkoutEm && mais(h.checkoutEm) });
    for (const l of await tx.colecao(contaLancamentos).listar((l) => l.reservaId === reservaId))
      await tx.colecao(contaLancamentos).atualizar(l.id, { criadoEm: mais(l.criadoEm) });
    const pags = await tx.colecao(pagamentos).listar((p) => p.reservaId === reservaId);
    const ids = new Set(pags.map((p) => p.id));
    for (const x of await tx.colecao(parcelas).listar((x) => ids.has(x.pagamentoId)))
      await tx.colecao(parcelas).atualizar(x.id, { prevista: adicionarDias(x.prevista, dias) });
    for (const p of pags) await tx.colecao(pagamentos).atualizar(p.id, { criadoEm: mais(p.criadoEm) });
    for (const c of await tx.colecao(comprovantes).listar((c) => c.reservaId === reservaId))
      await tx.colecao(comprovantes).atualizar(c.id, { emitidoEm: mais(c.emitidoEm) });
  });
}

// Leva um turno de caixa e os movimentos dele "dias" para trás.
async function deslocarTurno(turnoId: string, dias: number) {
  const mais = (d: Date) => new Date(d.getTime() + dias * DIA_MS);
  await db.transacao(async (tx) => {
    const t = (await tx.colecao(caixaTurnos).buscar(turnoId))!;
    await tx.colecao(caixaTurnos).atualizar(turnoId, { abertoEm: mais(t.abertoEm), fechadoEm: t.fechadoEm && mais(t.fechadoEm) });
    for (const m of await tx.colecao(caixaMovimentos).listar((m) => m.turnoId === turnoId))
      await tx.colecao(caixaMovimentos).atualizar(m.id, { criadoEm: mais(m.criadoEm) });
  });
}

// Preenche o banco novo. Lança erro (sem gravar nada de novo) se o banco já tiver dados.
export async function semear() {
  if (process.env.NODE_ENV === "production" && process.env.HOMOLOGACAO !== "1" && process.env.DEMO !== "1")
    throw new Error("Em produção, defina HOMOLOGACAO=1 (ou DEMO=1) para confirmar que este banco é de dados fictícios.");
  const [admin] = (await db.colecao(usuarios).listar()).sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
  if (!admin) throw new Error("Rode a instalação (npm run instalar) antes do seed.");
  if (await db.colecao(quartos).buscar(() => true))
    throw new Error("O banco já tem quartos. O seed de homologação é só para um banco novo.");
  if (await turnoAberto(db)) throw new Error("Há um caixa aberto. O seed precisa de um banco novo.");
  const ator: Ator = { usuarioId: admin.id, nome: admin.nome, permissoes: new Set(PERMISSOES) };
  const H = hojeBrasil();
  // Marca que este banco é de dados fictícios: só assim resetar-demo.ts aceita apagá-lo.
  if (!(await db.colecao(contadores).buscar((c) => c.nome === MARCA_DADOS_DEMO)))
    await db.colecao(contadores).inserir({ nome: MARCA_DADOS_DEMO, valor: 1 });
  const dia = (n: number): DataISO => adicionarDias(H, n);
  let chave = 0;
  const pagar = (reservaId: string, forma: FormaPagamento, valor: number, extra: { parcelas?: number; taxaBp?: number } = {}) =>
    registrarPagamento(ator, { reservaId, forma, valor, ...extra, chaveIdempotencia: `seed-${++chave}-pagamento` });

  // Hotel.
  await salvarHotel(ator, {
    ...(await obterHotel(db)),
    nome: "Pousada Mar Azul",
    documento: "12.345.678/0001-95",
    telefone: "(48) 3333-4444",
    email: "reservas@pousadamarazul.com.br",
    endereco: "Rua das Gaivotas, 210 - Praia do Rosa, Imbituba - SC, 88780-000",
    horarioCheckin: "14:00",
    horarioCheckout: "12:00",
    regras:
      "Silêncio das 22h às 8h.\nCafé da manhã das 7h às 10h30, no salão térreo.\nNão é permitido fumar nos quartos.\nAnimais de pequeno porte mediante consulta.",
    wifiRede: "MarAzul-Hospedes",
    wifiSenha: "ondas2026",
    prazoGuardaAnos: 5,
  });

  // Usuários: um por perfil, com senha conhecida e já trocada.
  const hash = await gerarHashSenha(SENHA_DEMO);
  for (const { perfil, nome, email } of CONTAS_DEMO) {
    const p = (await db.colecao(perfis).buscar((x) => x.nome === perfil))!;
    const { id } = await criarUsuario(ator, { nome, email, perfilId: p.id });
    await db.colecao(usuarios).atualizar(id, { senhaHash: hash, trocarSenha: false });
  }

  // Categorias, quartos e temporadas.
  const standard = await salvarCategoria(ator, { nome: "Standard", capacidade: 2, valorBase: 22000 });
  const superior = await salvarCategoria(ator, { nome: "Superior vista mar", capacidade: 3, valorBase: 32000 });
  const luxo = await salvarCategoria(ator, { nome: "Suíte Luxo", capacidade: 2, valorBase: 45000 });
  const familia = await salvarCategoria(ator, { nome: "Família", capacidade: 4, valorBase: 38000 });
  const q: Record<string, string> = {};
  const quartosPorCategoria: [string, string[]][] = [
    [standard.id, ["101", "102", "103", "104"]],
    [superior.id, ["201", "202", "203"]],
    [luxo.id, ["301", "302"]],
    [familia.id, ["401"]],
  ];
  for (const [categoriaId, numeros] of quartosPorCategoria)
    for (const numero of numeros) q[numero] = (await salvarQuarto(ator, { numero, categoriaId })).id;
  const valores = (fator: number) =>
    [
      [standard.id, 22000],
      [superior.id, 32000],
      [luxo.id, 45000],
      [familia.id, 38000],
    ].map(([categoriaId, base]) => ({ categoriaId: categoriaId as string, valor: Math.round((base as number) * fator) }));
  for (const [nome, inicio, fim, fator] of [
    ["Natal e Ano Novo", "2026-12-20", "2027-01-05", 1.8],
    ["Alta temporada de verão", "2027-01-06", "2027-02-04", 1.5],
    ["Carnaval", "2027-02-05", "2027-02-10", 2],
    ["Páscoa", "2027-03-25", "2027-03-29", 1.3],
    ["Férias de julho", "2027-07-01", "2027-07-31", 1.2],
  ] as const)
    await salvarTemporada(ator, { nome, inicio, fim, valores: valores(fator) });

  // Hóspedes.
  const brasileiro = (nome: string, base: string, d: Partial<DadosHospede>) =>
    criarHospede(ator, { nome, nacionalidade: "Brasil", pais: "Brasil", cpf: cpfDe(base), ...d });
  const carlos = await brasileiro("Carlos Eduardo Nunes", "381920475", {
    nascimento: "1979-03-14", sexo: "Masculino", profissao: "Engenheiro civil", telefone: "(11) 98765-1122",
    email: "carlos.nunes@exemplo.com", cep: "04538-132", endereco: "Av. Brigadeiro Faria Lima, 3000, ap. 52",
    cidade: "São Paulo", uf: "SP", procedencia: "São Paulo", destino: "São Paulo",
  });
  const fernanda = await brasileiro("Fernanda Oliveira Castro", "702153948", {
    nascimento: "1990-07-22", sexo: "Feminino", profissao: "Arquiteta", telefone: "(41) 99812-3344",
    email: "fernanda.castro@exemplo.com", cep: "80250-104", endereco: "Rua Visconde de Guarapuava, 1450",
    cidade: "Curitiba", uf: "PR", procedencia: "Curitiba", destino: "Florianópolis",
  });
  const mariana = await brasileiro("Mariana Lopes Ferreira", "519302847", {
    nascimento: "1985-11-02", sexo: "Feminino", profissao: "Professora", telefone: "(51) 99654-7788",
    email: "mariana.lf@exemplo.com", cep: "90570-020", endereco: "Rua Mostardeiro, 780",
    cidade: "Porto Alegre", uf: "RS", procedencia: "Porto Alegre", destino: "Porto Alegre",
  });
  const paulo = await brasileiro("Paulo Henrique Martins", "264819305", {
    nascimento: "1972-01-30", sexo: "Masculino", profissao: "Advogado", telefone: "(21) 99123-4567",
    email: "paulo.martins@exemplo.com", cep: "22071-100", endereco: "Av. Atlântica, 1702",
    cidade: "Rio de Janeiro", uf: "RJ", procedencia: "Rio de Janeiro", destino: "Rio de Janeiro",
  });
  const juliana = await brasileiro("Juliana Ribeiro Santos", "830471926", {
    nascimento: "1995-05-18", sexo: "Feminino", profissao: "Designer", telefone: "(31) 98877-6655",
    email: "ju.ribeiro@exemplo.com", cep: "30140-071", endereco: "Rua da Bahia, 1148",
    cidade: "Belo Horizonte", uf: "MG", procedencia: "Belo Horizonte", destino: "Belo Horizonte",
  });
  const ana = await brasileiro("Ana Beatriz Souza", "147258369", {
    nascimento: "1988-09-09", sexo: "Feminino", profissao: "Médica", telefone: "(48) 99988-1234",
    email: "ana.souza@exemplo.com", cep: "88015-200", endereco: "Rua Esteves Júnior, 250",
    cidade: "Florianópolis", uf: "SC", procedencia: "Florianópolis", destino: "Florianópolis",
  });
  const bruno = await brasileiro("Bruno Almeida Costa", "963852741", {
    nascimento: "1982-12-25", sexo: "Masculino", profissao: "Empresário", telefone: "(47) 99776-5544",
    email: "bruno.costa@exemplo.com", cep: "89010-000", endereco: "Rua XV de Novembro, 500",
    cidade: "Blumenau", uf: "SC", procedencia: "Blumenau", destino: "Garopaba",
  });
  const lucas = await brasileiro("Lucas Gabriel Rocha", "456123789", {
    nascimento: "1999-04-03", sexo: "Masculino", profissao: "Desenvolvedor", telefone: "(61) 98222-3344",
    email: "lucas.rocha@exemplo.com", cep: "70390-025", endereco: "SQS 308, Bloco C, ap. 104",
    cidade: "Brasília", uf: "DF", procedencia: "Brasília", destino: "Brasília",
  });
  const rafaela = await brasileiro("Rafaela Mendes Pinto", "321654987", {
    nascimento: "1993-08-27", sexo: "Feminino", profissao: "Nutricionista", telefone: "(19) 99345-6789",
    email: "rafaela.pinto@exemplo.com", cep: "13015-904", endereco: "Av. Francisco Glicério, 1200",
    cidade: "Campinas", uf: "SP", procedencia: "Campinas", destino: "Campinas",
  });
  const john = await criarHospede(ator, {
    nome: "John Michael Smith", nacionalidade: "Estados Unidos", passaporte: "548293716", nascimento: "1976-06-12",
    sexo: "Masculino", profissao: "Photographer", telefone: "+1 415 555 0142", email: "john.smith@example.com",
    endereco: "742 Evergreen Terrace", cidade: "San Francisco", pais: "Estados Unidos", procedencia: "Rio de Janeiro", destino: "Buenos Aires",
  });
  const emma = await criarHospede(ator, {
    nome: "Emma Schneider", nacionalidade: "Alemanha", passaporte: "C01X00T47", nascimento: "1991-02-08",
    sexo: "Feminino", profissao: "Lehrerin", telefone: "+49 30 1234567", email: "emma.schneider@example.de",
    endereco: "Friedrichstraße 112", cidade: "Berlim", pais: "Alemanha", procedencia: "São Paulo", destino: "Foz do Iguaçu",
  });

  const reservar = (titularId: string, quarto: string, entrada: DataISO, saida: DataISO, numeroHospedes = 1,
    situacao: "pendente" | "confirmada" = "confirmada", observacoes?: string): Promise<Reserva> =>
    criarReserva(ator, { titularId, quartoId: q[quarto], entrada, saida, numeroHospedes, situacao, observacoes });
  const entrar = (reservaId: string, acompanhantes: Acompanhante[] = []) => fazerCheckin(ator, { reservaId, acompanhantes });

  // Estadias que já terminaram: criadas hoje, hospedadas, deslocadas para a saída cair hoje,
  // check-out feito e então levadas para o passado.
  async function estadiaPassada(e: {
    titularId: string; quarto: string; noites: number; terminouHa: number; hospedes?: number;
    acompanhantes?: Acompanhante[]; acerto: (r: Reserva) => Promise<void>;
  }) {
    const r = await reservar(e.titularId, e.quarto, H, dia(e.noites), e.hospedes ?? 1);
    const h = await entrar(r.id, e.acompanhantes);
    await e.acerto(r);
    await deslocarReserva(r.id, -e.noites);
    await fazerCheckout(ator, { hospedagemId: h.id });
    await deslocarReserva(r.id, -e.terminouHa);
    await marcarLimpo(ator, q[e.quarto]);
    return r;
  }

  // Turno de caixa de 3 dias atrás: dinheiro de uma estadia, sangria e fechamento com R$ 5,00 a menos.
  const turno1 = await abrirTurno(ator, { valorInicial: 30000 });
  await estadiaPassada({
    titularId: mariana.id, quarto: "401", noites: 2, terminouHa: 3, hospedes: 4,
    acompanhantes: [
      { nome: "Roberto Ferreira", documento: "MG-12.345.678", nascimento: "1983-04-10" },
      { nome: "Sofia Ferreira", nascimento: "2015-02-20" },
      { nome: "Pedro Ferreira", nascimento: "2018-09-05" },
    ],
    acerto: async (r) => {
      await lancarExtra(ator, { reservaId: r.id, descricao: "Frigobar", valor: 4200 });
      await concederDesconto(ator, { reservaId: r.id, descricao: "Desconto cliente fiel", valor: 7600 });
      await pagar(r.id, "dinheiro", 72600);
    },
  });
  await registrarSangria(ator, { valor: 60000, motivo: "Depósito no cofre" });
  await fecharTurno(ator, { turnoId: turno1.id, valorContado: 42100 });
  await deslocarTurno(turno1.id, -3);

  // Estadias pagas sem dinheiro: PIX, débito e crédito parcelado.
  await estadiaPassada({
    titularId: carlos.id, quarto: "101", noites: 3, terminouHa: 10,
    acerto: async (r) => {
      await lancarExtra(ator, { reservaId: r.id, descricao: "Lavanderia", valor: 3500 });
      await pagar(r.id, "pix", 69500);
      await emitirComprovante(ator, { tipo: "extrato_fechamento", reservaId: r.id });
    },
  });
  await estadiaPassada({
    titularId: fernanda.id, quarto: "201", noites: 2, terminouHa: 6, hospedes: 2,
    acompanhantes: [{ nome: "Gustavo Castro", documento: "PR-9.876.543" }],
    acerto: async (r) => {
      const p = await pagar(r.id, "cartao_credito", 64000, { parcelas: 3, taxaBp: 349 });
      await emitirComprovante(ator, { tipo: "pagamento", reservaId: r.id, pagamentoId: p.id });
    },
  });
  await estadiaPassada({
    titularId: john.id, quarto: "301", noites: 4, terminouHa: 40, hospedes: 2,
    acompanhantes: [{ nome: "Laura Smith", documento: "US-77441122" }],
    acerto: async (r) => {
      await lancarExtra(ator, { reservaId: r.id, descricao: "Passeio de barco", valor: 25000 });
      await pagar(r.id, "cartao_credito", 205000, { parcelas: 2, taxaBp: 299 });
    },
  });
  await estadiaPassada({
    titularId: juliana.id, quarto: "102", noites: 1, terminouHa: 15,
    acerto: async (r) => {
      await pagar(r.id, "cartao_debito", 22000);
    },
  });
  // A primeira parcela do John já caiu na conta do hotel.
  const doJohn = new Set((await db.colecao(reservas).listar((r) => r.titularId === john.id)).map((r) => r.id));
  const pagamentosDoJohn = new Set(
    (await db.colecao(pagamentos).listar((p) => doJohn.has(p.reservaId))).map((p) => p.id),
  );
  const primeira = (await db.colecao(parcelas).buscar((x) => pagamentosDoJohn.has(x.pagamentoId) && x.numero === 1))!;
  await baixarParcelas(ator, { ids: [primeira.id], recebidaEm: dia(-14) });

  // Não compareceu (há 5 dias) e cancelada com multa e devolução do resto do sinal.
  const naoVeio = await reservar(paulo.id, "103", H, dia(2), 1, "confirmada", "Chegada prevista após as 22h.");
  await marcarNaoCompareceu(ator, naoVeio.id);
  await deslocarReserva(naoVeio.id, -5);
  const cancelada = await reservar(rafaela.id, "202", dia(25), dia(28), 2);
  const sinal = await pagar(cancelada.id, "pix", 20000);
  await cancelarReserva(ator, { reservaId: cancelada.id, motivo: "Hóspede pediu cancelamento por motivo de saúde." });
  await lancarExtra(ator, { reservaId: cancelada.id, descricao: "Multa de cancelamento", valor: 6000 });
  await estornarPagamento(ator, {
    pagamentoId: sinal.id, valor: 14000, motivo: "Devolução do sinal descontada a multa", chaveIdempotencia: "seed-estorno-sinal",
  });

  // Turno de ontem: uma despesa paga com dinheiro da gaveta, fechado sem diferença.
  const despesas = new Map<string, string>();
  for (const nome of ["Lavanderia", "Manutenção", "Alimentos e bebidas", "Energia e água", "Produtos de limpeza", "Internet e telefone"])
    despesas.set(nome, (await salvarCategoriaDespesa(ator, { nome })).id);
  const turno2 = await abrirTurno(ator, { valorInicial: 30000 });
  await criarDespesa(ator, {
    categoriaId: despesas.get("Alimentos e bebidas")!, descricao: "Pães e frutas do café da manhã", valor: 8500, data: dia(-1),
    situacao: "paga", forma: "dinheiro", doCaixa: true,
  });
  await fecharTurno(ator, { turnoId: turno2.id, valorContado: 21500 });
  await deslocarTurno(turno2.id, -1);

  // Despesas pagas e a pagar.
  for (const [categoria, descricao, valor, data, paga] of [
    ["Lavanderia", "Lavagem de enxoval da semana", 38000, dia(-7), "pix"],
    ["Energia e água", "Conta de energia elétrica", 124000, dia(-12), "boleto"],
    ["Manutenção", "Conserto do chuveiro do 203", 18000, dia(-4), "pix"],
    ["Produtos de limpeza", "Material de limpeza do mês", 46000, dia(-9), "cartao_debito"],
    ["Internet e telefone", "Internet fibra 500 MB", 19990, dia(5), null],
    ["Energia e água", "Conta de água", 38700, dia(8), null],
    ["Manutenção", "Revisão dos aparelhos de ar-condicionado", 95000, dia(12), null],
  ] as const)
    await criarDespesa(ator, {
      categoriaId: despesas.get(categoria)!, descricao, valor, data,
      situacao: paga ? "paga" : "a_pagar", forma: paga ?? undefined,
    });

  // Caixa de hoje, aberto.
  await abrirTurno(ator, { valorInicial: 30000 });
  await registrarReforco(ator, { valor: 10000, motivo: "Troco em notas pequenas" });

  // Hospedados agora: a Ana chegou ontem, o Bruno sai hoje e o Lucas está com a saída atrasada.
  const anaR = await reservar(ana.id, "103", H, dia(3), 2, "confirmada", "Aniversário de casamento: deixar flores no quarto.");
  await entrar(anaR.id, [{ nome: "Marcelo Souza", documento: "SC-4.567.890", nascimento: "1986-03-03" }]);
  await deslocarReserva(anaR.id, -1);
  await lancarExtra(ator, { reservaId: anaR.id, descricao: "Jantar no restaurante", valor: 18000 });
  const pAna = await pagar(anaR.id, "pix", 30000);
  await emitirComprovante(ator, { tipo: "pagamento", reservaId: anaR.id, pagamentoId: pAna.id });

  const brunoR = await reservar(bruno.id, "202", H, dia(2), 1);
  await entrar(brunoR.id);
  await deslocarReserva(brunoR.id, -2);
  await lancarExtra(ator, { reservaId: brunoR.id, descricao: "Frigobar", valor: 2800 });
  await pagar(brunoR.id, "dinheiro", 40000);

  const lucasR = await reservar(lucas.id, "203", H, dia(1), 1);
  await entrar(lucasR.id);
  await deslocarReserva(lucasR.id, -2);

  // Chegam hoje e nos próximos dias.
  const chegando = await reservar(carlos.id, "302", H, dia(4), 2, "confirmada", "Pediu berço extra.");
  await pagar(chegando.id, "pix", 45000);
  await reservar(emma.id, "301", dia(5), dia(9), 1, "confirmada", "Chega pelo aeroporto de Florianópolis por volta das 16h.");
  await reservar(rafaela.id, "401", dia(12), dia(15), 3, "pendente");
  const natal = await reservar(fernanda.id, "201", "2026-12-23", "2026-12-27", 2);
  await pagar(natal.id, "cartao_credito", 80000, { parcelas: 4, taxaBp: 349 });
  await reservar(juliana.id, "101", "2027-02-06", "2027-02-10", 2, "pendente", "Carnaval: quer quarto silencioso.");

  // Quarto 104 em manutenção nos próximos dias e o 102 esperando limpeza.
  await criarBloqueio(ator, { quartoId: q["104"], inicio: H, fim: dia(3), motivo: "Troca do ar-condicionado" });
  await marcarSujo(ator, q["102"]);
}

