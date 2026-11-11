// O que é: monta o que a página pública do hóspede pode mostrar, aplicando as regras de privacidade.
// Onde é usado: qrcode/service.ts (dadosPaginaHospede) e a rota /r/[token].

import type { DataISO } from "@/lib/datas";
import type { ResumoConta } from "@/modules/cobranca/rules";
import type { Hotel } from "@/modules/hotel/service";
import type { SituacaoReserva } from "@/modules/reservas/rules";

export type PaginaHospede = {
  hotel: Pick<Hotel, "nome" | "telefone" | "email" | "endereco" | "horarioCheckin" | "horarioCheckout" | "regras">;
  primeiroNome: string;
  quarto: string;
  entrada: DataISO;
  saida: DataISO;
  itens: { tipo: "extra" | "desconto"; descricao: string; valor: number }[];
  noites: number;
  total: number;
  pago: number;
  saldo: number;
  wifi: { rede: string; senha: string } | null;
};

// Escolhe campo a campo o que vai para a página. Dados pessoais do hóspede nunca entram.
export function montarPaginaHospede(e: {
  hotel: Hotel;
  reserva: { situacao: SituacaoReserva; titularNome: string; entrada: DataISO; saida: DataISO; quarto: string };
  conta: ResumoConta;
  itens: { tipo: "extra" | "desconto"; descricao: string; valor: number }[];
}): PaginaHospede {
  const { hotel, reserva, conta } = e;
  return {
    hotel: {
      nome: hotel.nome,
      telefone: hotel.telefone,
      email: hotel.email,
      endereco: hotel.endereco,
      horarioCheckin: hotel.horarioCheckin,
      horarioCheckout: hotel.horarioCheckout,
      regras: hotel.regras,
    },
    primeiroNome: reserva.titularNome.trim().split(/\s+/)[0] ?? "",
    quarto: reserva.quarto,
    entrada: reserva.entrada,
    saida: reserva.saida,
    itens: e.itens.map((i) => ({ tipo: i.tipo, descricao: i.descricao, valor: i.valor })),
    noites: conta.noites,
    total: conta.total,
    pago: conta.pago,
    saldo: conta.saldo,
    wifi:
      reserva.situacao === "em_hospedagem" && hotel.wifiSenha
        ? { rede: hotel.wifiRede, senha: hotel.wifiSenha }
        : null,
  };
}
