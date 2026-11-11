// O que é: a seção da reserva com o link e o QR Code do hóspede, e a revogação.
// Onde é usado: reservas/[id]/page.tsx.

import { db } from "@/lib/db";
import { garantirLink, qrSvg, urlHospede } from "@/modules/qrcode/service";
import { RevogarLink } from "./link-formulario";

// Mostra o link ativo (criando um se ainda não houver) e o botão de revogar.
export async function SecaoLinkHospede({ reservaId, podeRevogar }: { reservaId: string; podeRevogar: boolean }) {
  const url = urlHospede((await garantirLink(db, reservaId)).token);
  const svg = await qrSvg(url);
  return (
    <section aria-labelledby="titulo-link" className="space-y-3 rounded border border-linha bg-superficie p-4">
      <h2 id="titulo-link" className="text-lg font-semibold">
        Link do hóspede
      </h2>
      <div className="flex flex-wrap items-start gap-4">
        {/* SVG gerado pela biblioteca qrcode a partir do nosso endereço, não de texto digitado. */}
        <div className="w-28 shrink-0 bg-white" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm text-tinta-suave">O hóspede vê a estadia e a conta por este endereço, sem login.</p>
          <p className="break-all font-mono text-sm">{url}</p>
          {podeRevogar && <RevogarLink reservaId={reservaId} />}
        </div>
      </div>
    </section>
  );
}
