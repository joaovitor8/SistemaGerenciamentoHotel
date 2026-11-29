// O que é: a página de apresentação do produto, para donos de pousada e hotel conhecerem e testarem.
// Onde é usado: rota /apresentacao. Na demonstração (DEMO=1), é o que o endereço principal mostra a quem
// não está logado (src/proxy.ts). Contatos vêm de CONTATO_WHATSAPP e CONTATO_EMAIL no .env.

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { modoDemo } from "@/lib/demo";
import { AUTOR, NOME_PRODUTO } from "@/ui/marca";

// Lê os contatos a cada acesso: mudam no .env do servidor, sem precisar de novo build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${NOME_PRODUTO}: sistema de recepção para pousadas e hotéis` },
  description:
    "Reservas, check-in, limpeza dos quartos, caixa e pagamentos da sua hospedagem num só lugar. Teste a demonstração sem cadastro.",
  robots: { index: true, follow: true },
};

// Dias e reservas do mapa de exemplo da abertura. A coluna é o dia (0 a 6) e o tamanho, as noites.
const DIAS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const MAPA: { quarto: string; reservas: { inicio: number; noites: number; nome: string; tipo: "hospedado" | "confirmada" | "pendente" | "manutencao" }[] }[] = [
  { quarto: "101", reservas: [{ inicio: 0, noites: 3, nome: "Ana B.", tipo: "hospedado" }, { inicio: 4, noites: 3, nome: "Família Lima", tipo: "confirmada" }] },
  { quarto: "102", reservas: [{ inicio: 1, noites: 2, nome: "Carlos N.", tipo: "confirmada" }] },
  { quarto: "103", reservas: [{ inicio: 0, noites: 2, nome: "Ar-condicionado", tipo: "manutencao" }, { inicio: 3, noites: 4, nome: "Juliana R.", tipo: "pendente" }] },
  { quarto: "201", reservas: [{ inicio: 0, noites: 5, nome: "John Smith", tipo: "hospedado" }] },
  { quarto: "202", reservas: [{ inicio: 2, noites: 2, nome: "Bruno C.", tipo: "confirmada" }, { inicio: 5, noites: 2, nome: "Emma S.", tipo: "confirmada" }] },
  { quarto: "301", reservas: [{ inicio: 1, noites: 6, nome: "Fernanda C.", tipo: "hospedado" }] },
];
const COR_RESERVA = {
  hospedado: "bg-pinho text-white",
  confirmada: "bg-reservado text-white",
  pendente: "border border-dashed border-reservado bg-reservado/10 text-tinta",
  manutencao: "bg-manutencao/15 text-manutencao",
};

// O mapa de reservas desenhado em HTML: a peça mais conhecida de qualquer recepção.
function MapaExemplo() {
  return (
    <div
      role="img"
      aria-label="Mapa de reservas de exemplo: seis quartos ao longo de uma semana, com hóspedes no quarto, reservas confirmadas, uma pendente e um quarto em manutenção."
      className="rounded-lg bg-papel p-3 text-tinta shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)] sm:p-4"
    >
      <div className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] text-[11px] sm:text-xs">
        <span />
        {DIAS.map((d, i) => (
          <span key={d} className={`pb-2 text-center ${i === 0 ? "font-semibold text-pinho" : "text-tinta-suave"}`}>
            {d}
          </span>
        ))}
        {MAPA.map((linha) => (
          <div key={linha.quarto} className="contents">
            <span className="flex items-center border-t border-linha py-1.5">
              <span className="rounded-sm bg-latao/15 px-1.5 py-0.5 font-semibold text-[#6b4e12]">{linha.quarto}</span>
            </span>
            <div className="relative col-span-7 grid grid-cols-7 border-t border-linha py-1.5">
              {linha.reservas.map((r) => (
                <span
                  key={r.nome}
                  className={`truncate rounded px-1.5 py-1 font-medium ${COR_RESERVA[r.tipo]}`}
                  style={{ gridColumn: `${r.inicio + 1} / span ${r.noites}` }}
                >
                  {r.nome}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-linha pt-3 text-[11px] text-tinta-suave sm:text-xs">
        {(
          [
            ["hospedado", "No quarto"],
            ["confirmada", "Confirmada"],
            ["pendente", "Pendente"],
            ["manutencao", "Manutenção"],
          ] as const
        ).map(([tipo, nome]) => (
          <span key={tipo} className="flex items-center gap-1.5">
            <span className={`inline-block size-2.5 rounded-sm ${COR_RESERVA[tipo]}`} />
            {nome}
          </span>
        ))}
      </div>
    </div>
  );
}

// Botão-link do padrão da página.
function BotaoLink({ href, children, claro = false }: { href: string; children: React.ReactNode; claro?: boolean }) {
  const estilo = claro
    ? "bg-papel text-pinho hover:bg-white"
    : "bg-pinho text-white hover:bg-pinho-escuro";
  const externo = href.startsWith("http") || href.startsWith("mailto:");
  return (
    <Link
      href={href}
      {...(externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`inline-flex min-h-12 items-center justify-center rounded-md px-6 text-base font-semibold ${estilo}`}
    >
      {children}
    </Link>
  );
}

const PROBLEMAS: [string, string][] = [
  ["Quarto vendido duas vezes", "O sistema não deixa. Se duas pessoas salvarem a mesma reserva ao mesmo tempo, só uma passa, e a outra vê qual reserva já ocupa o quarto."],
  ["Hóspede saiu e a limpeza não ficou sabendo", "No check-out o quarto vai sozinho para \"em limpeza\". A camareira marca como limpo pelo celular, e a recepção vê na hora."],
  ["Caixa que não fecha no fim do dia", "Cada pagamento em dinheiro, sangria e despesa entra no turno. No fechamento, o sistema mostra quanto devia ter na gaveta e a diferença."],
  ["Parcelas do cartão que ninguém confere", "O crédito parcelado gera as parcelas com a data prevista e o valor líquido, já descontada a taxa da maquininha."],
  ["Hóspede perguntando a senha do Wi-Fi e quanto deve", "O comprovante traz um QR Code. Pelo celular, o hóspede vê a conta, as regras da casa e o Wi-Fi durante a estadia."],
  ["Ficha de hóspede em papel e dados soltos", "Cadastro com os campos da ficha de hóspede (FNRH), CPF mascarado nas telas e ferramentas para atender pedidos da LGPD."],
];

const ESTADIA: [string, string][] = [
  ["Reserva", "Clique no dia livre do mapa. O valor das diárias sai da categoria do quarto e das temporadas."],
  ["Check-in", "Confira o documento e anote os acompanhantes. O quarto fica ocupado."],
  ["Conta", "Lance o frigobar e os serviços, dê descontos e receba em dinheiro, PIX, débito ou crédito parcelado."],
  ["Check-out", "Com a conta zerada, a estadia termina e o quarto vai para a limpeza."],
  ["Comprovante", "Emita o PDF com o QR Code do hóspede. Não tem valor fiscal, mas acaba com o recibo à mão."],
];

const PERFIS: [string, string][] = [
  ["Recepção", "Mapa, reservas, check-in e check-out, pagamentos e caixa."],
  ["Governança", "Só os quartos: o que precisa de limpeza e o que está em manutenção, em botões grandes para o celular."],
  ["Financeiro", "Caixa, despesas, parcelas do cartão e relatórios de entradas e saídas."],
  ["Gerente", "Tudo da operação, mais estornos, descontos, relatórios e o histórico de quem fez o quê."],
];

// Monta a página com os contatos configurados no servidor.
export default function PaginaApresentacao() {
  if (!modoDemo()) notFound();
  const whatsapp = process.env.CONTATO_WHATSAPP?.replace(/\D/g, "");
  const email = process.env.CONTATO_EMAIL?.trim();
  const linkWhatsapp = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(`Olá! Vi o ${NOME_PRODUTO} e quero saber mais.`)}`
    : null;

  return (
    <div className="bg-papel text-tinta">
      <header className="bg-pinho text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <span className="text-lg font-semibold tracking-tight">{NOME_PRODUTO}</span>
          <Link href="/login" className="text-sm font-semibold underline-offset-4 hover:underline">
            Entrar
          </Link>
        </div>

        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:pt-12 lg:pb-24">
          <div>
            <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl lg:text-6xl">
              A recepção da sua pousada num só lugar
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
              Reservas, quartos, limpeza, caixa e pagamentos, sem caderno e sem planilha. Funciona no computador do
              balcão e no celular da equipe.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <BotaoLink href="/login" claro>
                Testar agora
              </BotaoLink>
              {linkWhatsapp && (
                <Link
                  href={linkWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center rounded-md border border-white/40 px-6 text-base font-semibold hover:bg-white/10"
                >
                  Conversar no WhatsApp
                </Link>
              )}
            </div>
            <p className="mt-4 text-sm text-white/70">A demonstração não pede cadastro: escolha um perfil e use à vontade.</p>
          </div>
          <MapaExemplo />
        </div>
      </header>

      <main>
        <section aria-labelledby="titulo-problemas" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="titulo-problemas" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Os problemas de todo dia na recepção, resolvidos
          </h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {PROBLEMAS.map(([problema, solucao]) => (
              <div key={problema} className="border-l-4 border-latao pl-5">
                <dt className="text-lg font-semibold">{problema}</dt>
                <dd className="mt-1.5 leading-relaxed text-tinta-suave">{solucao}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="titulo-telas" className="bg-white py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="titulo-telas" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              Feito para o balcão e para o celular
            </h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-tinta-suave">
              Telas reais da demonstração, com dados de exemplo da Pousada Mar Azul.
            </p>
            <figure className="mt-10">
              <Image
                src="/apresentacao/mapa.webp"
                alt="Tela do mapa de reservas no computador: quartos nas linhas, dias nas colunas e as reservas coloridas por situação."
                width={1440}
                height={900}
                className="w-full rounded-lg border border-linha"
              />
              <figcaption className="mt-3 text-sm text-tinta-suave">
                O mapa de reservas: quem está, quem chega e qual quarto está livre na semana.
              </figcaption>
            </figure>
            <div className="mt-12 grid gap-10 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-start">
              <figure>
                <Image
                  src="/apresentacao/dashboard.webp"
                  alt="Tela inicial com o resumo do dia: ocupação, chegadas, saídas, receita e situação dos quartos."
                  width={1440}
                  height={900}
                  className="w-full rounded-lg border border-linha"
                />
                <figcaption className="mt-3 text-sm text-tinta-suave">O resumo do dia, logo ao entrar.</figcaption>
              </figure>
              <figure>
                <Image
                  src="/apresentacao/quartos-celular.webp"
                  alt="Tela de quartos no celular, com a situação de cada quarto e botões de limpeza."
                  width={780}
                  height={1688}
                  className="mx-auto w-full max-w-60 rounded-[1.75rem] border-[6px] border-tinta"
                />
                <figcaption className="mt-3 text-sm text-tinta-suave">A governança no celular.</figcaption>
              </figure>
              <figure>
                <Image
                  src="/apresentacao/hospede-celular.webp"
                  alt="Página do hóspede no celular, aberta pelo QR Code do comprovante, com o Wi-Fi, a conta e as regras da pousada."
                  width={780}
                  height={1688}
                  className="mx-auto w-full max-w-60 rounded-[1.75rem] border-[6px] border-tinta"
                />
                <figcaption className="mt-3 text-sm text-tinta-suave">O que o hóspede vê pelo QR Code.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section aria-labelledby="titulo-estadia" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="titulo-estadia" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            Uma estadia, do começo ao fim
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-5 md:gap-6">
            {ESTADIA.map(([etapa, texto], i) => (
              <li key={etapa}>
                <span aria-hidden className="text-sm font-semibold text-latao">
                  {i + 1}
                </span>
                <h3 className="mt-1 text-lg font-semibold">{etapa}</h3>
                <p className="mt-1.5 leading-relaxed text-tinta-suave">{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="titulo-perfis" className="border-y border-linha bg-white py-16 lg:py-24">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <div>
              <h2 id="titulo-perfis" className="text-3xl font-bold tracking-tight sm:text-4xl">
                Cada pessoa vê só o que precisa
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-tinta-suave">
                Você define o que cada perfil pode fazer. Estornos, descontos e fechamentos de caixa ficam registrados
                com nome e horário.
              </p>
            </div>
            <dl className="divide-y divide-linha border-y border-linha">
              {PERFIS.map(([perfil, texto]) => (
                <div key={perfil} className="grid gap-1 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
                  <dt className="font-semibold">{perfil}</dt>
                  <dd className="leading-relaxed text-tinta-suave">{texto}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="titulo-mais" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="titulo-mais" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            E mais o que uma hospedagem precisa
          </h2>
          <ul className="mt-8 grid max-w-4xl gap-x-12 gap-y-3 text-lg sm:grid-cols-2">
            {[
              "Tarifas por temporada: Natal, Carnaval, férias",
              "Relatórios de ocupação, diária média e movimento",
              "Exportação para Excel e versão para imprimir",
              "Despesas a pagar e pagas, por categoria",
              "Bloqueio de quartos para manutenção",
              "Backup automático todos os dias, criptografado",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden className="mt-2.5 size-2 shrink-0 rounded-full bg-latao" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="titulo-contato" className="bg-pinho text-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <h2 id="titulo-contato" className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              Veja com a sua equipe se ele serve para a sua pousada
            </h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/85">
              Abra a demonstração no computador e no celular. Se gostar, chame para conversar sobre colocar no ar com
              os seus quartos e as suas tarifas.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <BotaoLink href="/login" claro>
                Testar agora
              </BotaoLink>
              {linkWhatsapp && (
                <Link
                  href={linkWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center rounded-md border border-white/40 px-6 text-base font-semibold hover:bg-white/10"
                >
                  Conversar no WhatsApp
                </Link>
              )}
              {email && (
                <a
                  href={`mailto:${email}`}
                  className="inline-flex min-h-12 items-center rounded-md px-2 text-base font-semibold underline underline-offset-4"
                >
                  {email}
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-sm text-tinta-suave sm:px-6">
        {NOME_PRODUTO}. Desenvolvido por {AUTOR}.
      </footer>
    </div>
  );
}
