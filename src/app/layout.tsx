// O que é: a estrutura HTML de todas as páginas.
// Onde é usado: o Next.js aplica em todas as rotas.

import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { NOME_PRODUTO } from "@/ui/marca";
import "./globals.css";

const fonte = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: NOME_PRODUTO, template: `%s · ${NOME_PRODUTO}` },
  robots: { index: false, follow: false },
};

// Monta o HTML base, com idioma e fonte.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${fonte.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
