// O que é: a folha para imprimir os QR Codes das portas de todos os quartos ativos.
// Onde é usado: rota /admin/quartos/qrcodes, aberta pela tela de quartos.

import { obterAtor } from "@/modules/acesso/sessao-next";
import { qrSvg, urlQuarto } from "@/modules/qrcode/service";
import { listarQuartos } from "@/modules/quartos/service";
import { BotaoImprimir } from "@/ui/imprimir";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";

export const metadata = { title: "QR Codes dos quartos" };

// Um QR por quarto ativo, com o número embaixo, em grade que cabe na folha.
export default async function PaginaQrCodes() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("quartos.configurar")) return <AcessoNegado />;
  const ativos = (await listarQuartos(ator)).filter((q) => q.ativo);
  const qrs = await Promise.all(ativos.map((q) => qrSvg(urlQuarto(q.codigoQr))));
  return (
    <>
      <div className="nao-imprimir">
        <CabecalhoPagina titulo="QR Codes dos quartos" descricao="Cole cada código na porta. Quem lê precisa entrar no sistema." />
      </div>
      <p className="mb-4">
        <BotaoImprimir />
      </p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 print:grid-cols-3">
        {ativos.map((q, i) => (
          <figure
            key={q.id}
            aria-labelledby={`qr-${q.id}`}
            className="break-inside-avoid rounded border border-linha bg-white p-3 text-center"
          >
            {/* SVG gerado pela biblioteca qrcode a partir do nosso endereço, não de texto digitado. */}
            <div className="mx-auto max-w-40" dangerouslySetInnerHTML={{ __html: qrs[i] }} />
            <figcaption id={`qr-${q.id}`} className="mt-2 text-lg font-semibold">
              Quarto {q.numero}
            </figcaption>
          </figure>
        ))}
      </div>
      {ativos.length === 0 && <p className="text-tinta-suave">Nenhum quarto ativo.</p>}
    </>
  );
}
