// O que é: a página que o hóspede abre pelo QR Code do comprovante, sem login.
// Onde é usado: rota /r/[token]. O link vem de qrcode/service.ts (urlHospede).

import type { Metadata } from "next";
import { headers } from "next/headers";
import { formatarData } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { limitar } from "@/lib/limite";
import { dadosPaginaHospede } from "@/modules/qrcode/service";

export const metadata: Metadata = { title: "Sua estadia", robots: { index: false, follow: false } };

// Moldura comum: o mesmo visual para a página válida e para o aviso.
function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-papel px-4 py-8">
      <main className="mx-auto max-w-lg space-y-6">{children}</main>
    </div>
  );
}

// Mostra a estadia do hóspede, ou o mesmo aviso para link inexistente, revogado ou expirado.
export default async function PaginaHospede({ params }: { params: Promise<{ token: string }> }) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!limitar(`r:${ip}`, 60, 60_000))
    return (
      <Moldura>
        <h1 className="text-2xl font-semibold">Muitos acessos</h1>
        <p>Aguarde um minuto e abra o link de novo.</p>
      </Moldura>
    );
  const p = await dadosPaginaHospede((await params).token);
  if (!p)
    return (
      <Moldura>
        <h1 className="text-2xl font-semibold">Link indisponível</h1>
        <p>Este link não está mais disponível. Fale com a recepção do hotel.</p>
      </Moldura>
    );

  return (
    <Moldura>
      <header className="border-b border-linha pb-4">
        <p className="text-sm text-tinta-suave">{p.hotel.nome}</p>
        <h1 className="text-2xl font-semibold">Olá, {p.primeiroNome}</h1>
        <p className="mt-1">
          Quarto {p.quarto} · {formatarData(p.entrada)} a {formatarData(p.saida)}
        </p>
      </header>

      {p.wifi && (
        <section aria-labelledby="titulo-wifi" className="rounded border border-linha bg-superficie p-4">
          <h2 id="titulo-wifi" className="font-semibold">Wi-Fi</h2>
          <p>
            Rede: <strong>{p.wifi.rede}</strong>
          </p>
          <p>
            Senha: <strong className="font-mono">{p.wifi.senha}</strong>
          </p>
        </section>
      )}

      <section aria-labelledby="titulo-conta" className="space-y-2">
        <h2 id="titulo-conta" className="font-semibold">Sua conta</h2>
        <table className="w-full text-sm [&_td]:border-t [&_td]:border-linha [&_td]:py-2">
          <tbody>
            <tr>
              <td>Diárias</td>
              <td className="text-right">{formatarBRL(p.noites)}</td>
            </tr>
            {p.itens.map((i, n) => (
              <tr key={n}>
                <td>{i.descricao}</td>
                <td className="text-right">{formatarBRL(i.tipo === "desconto" ? -i.valor : i.valor)}</td>
              </tr>
            ))}
            <tr>
              <td>Pago</td>
              <td className="text-right">{formatarBRL(-p.pago)}</td>
            </tr>
            <tr className="font-semibold">
              <td>Saldo</td>
              <td className="text-right">{formatarBRL(p.saldo)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section aria-labelledby="titulo-hotel" className="space-y-1 text-sm">
        <h2 id="titulo-hotel" className="text-base font-semibold">Informações do hotel</h2>
        <p>
          Check-in a partir das {p.hotel.horarioCheckin}. Check-out até as {p.hotel.horarioCheckout}.
        </p>
        {p.hotel.regras && <p className="whitespace-pre-line">{p.hotel.regras}</p>}
        {p.hotel.telefone && <p>Telefone: {p.hotel.telefone}</p>}
        {p.hotel.email && <p>E-mail: {p.hotel.email}</p>}
        {p.hotel.endereco && <p>{p.hotel.endereco}</p>}
      </section>
    </Moldura>
  );
}
