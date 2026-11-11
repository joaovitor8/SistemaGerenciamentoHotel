// O que é: links seguros do hóspede e geração dos QR Codes.
// Onde é usado: comprovantes, página da reserva, folha de QR dos quartos e as páginas /r e /q.

import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import QRCode from "qrcode";
import { db, type Db } from "@/lib/db";
import { exigirPermissao, registrarAuditoria, type Ator } from "@/modules/acesso/service";
import { lancamentosDaConta, resumoDaConta } from "@/modules/cobranca/service";
import { obterNomeHospede } from "@/modules/hospedes/service";
import { obterHotel } from "@/modules/hotel/service";
import { obterQuarto } from "@/modules/quartos/service";
import { encerramentoDaReserva, obterReservaInterna } from "@/modules/reservas/service";
import { montarPaginaHospede, type PaginaHospede } from "./pagina";
import { linkValido } from "./rules";
import { linksHospede } from "./schema";

const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

// Endereço público que o hóspede abre pelo QR do comprovante.
export function urlHospede(token: string): string {
  return `${APP_URL}/r/${token}`;
}

// Endereço da ficha do quarto, impresso no QR da porta.
export function urlQuarto(codigo: string): string {
  return `${APP_URL}/q/${codigo}`;
}

// Devolve o link ativo da reserva, criando um se ainda não existir.
export async function garantirLink(tx: Db, reservaId: string): Promise<{ token: string }> {
  const ativo = async () =>
    (
      await tx
        .select({ token: linksHospede.token })
        .from(linksHospede)
        .where(and(eq(linksHospede.reservaId, reservaId), isNull(linksHospede.revogadoEm)))
    )[0];
  const existente = await ativo();
  if (existente) return existente;
  const novo = await tx
    .insert(linksHospede)
    .values({ reservaId, token: randomBytes(32).toString("base64url") })
    .onConflictDoNothing()
    .returning({ token: linksHospede.token });
  // Outra chamada criou o link ao mesmo tempo: usa o dela.
  return novo[0] ?? (await ativo())!;
}

// Descobre a reserva de um token. Devolve null se o link não existe, foi revogado ou expirou.
export async function resolverLink(token: string, agora: Date = new Date()): Promise<{ reservaId: string } | null> {
  const [link] = await db.select().from(linksHospede).where(eq(linksHospede.token, token));
  if (!link) return null;
  const encerradaEm = await encerramentoDaReserva(db, link.reservaId);
  return linkValido({ revogadoEm: link.revogadoEm, encerradaEm }, agora) ? { reservaId: link.reservaId } : null;
}

// O que a página pública mostra para um token. Null quando o link não vale, sem dizer o motivo.
export async function dadosPaginaHospede(token: string): Promise<PaginaHospede | null> {
  const link = await resolverLink(token);
  if (!link) return null;
  const reserva = await obterReservaInterna(db, link.reservaId);
  const [hotel, titularNome, quarto, conta, itens] = await Promise.all([
    obterHotel(db),
    obterNomeHospede(db, reserva.titularId),
    obterQuarto(db, reserva.quartoId),
    resumoDaConta(db, reserva.id),
    lancamentosDaConta(db, reserva.id),
  ]);
  return montarPaginaHospede({
    hotel,
    reserva: { situacao: reserva.situacao, titularNome, entrada: reserva.entrada, saida: reserva.saida, quarto: quarto.numero },
    conta,
    itens,
  });
}

// Revoga o link ativo. O próximo pedido gera outro token.
export async function revogarLink(ator: Ator, reservaId: string, tx: Db = db): Promise<void> {
  exigirPermissao(ator, "links.revogar");
  await tx.transaction(async (t) => {
    await obterReservaInterna(t, reservaId);
    await desativarLinks(t, [reservaId]);
    await registrarAuditoria(t, { ator, acao: "link.revogado", entidade: "reserva", entidadeId: reservaId });
  });
}

// Revoga os links ativos dessas reservas, sem auditoria própria. Usado por revogarLink e pela LGPD.
export async function desativarLinks(tx: Db, reservaIds: string[]): Promise<void> {
  if (reservaIds.length === 0) return;
  await tx
    .update(linksHospede)
    .set({ revogadoEm: new Date() })
    .where(and(inArray(linksHospede.reservaId, reservaIds), isNull(linksHospede.revogadoEm)));
}

// QR Code em SVG, para telas e impressão.
export function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 1 });
}

// QR Code como imagem PNG em data URL, para o PDF.
export function qrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, { margin: 1, width: 240 });
}
