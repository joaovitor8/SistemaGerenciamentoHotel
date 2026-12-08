// O que é: configuração do Next.js.
// Onde é usado: "npm run dev" e "npm run build".

import type { NextConfig } from "next";

// Política de conteúdo: só recursos do próprio sistema, e nenhum site pode exibir o sistema dentro de um iframe.
// O Next injeta scripts inline; em desenvolvimento ele também usa eval para recarregar o código.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Cabeçalhos de segurança em todas as respostas. O HSTS só vale quando o acesso é por HTTPS.
  async headers() {
    return [
      // O PDF do comprovante fica sem CSP: o leitor de PDF de alguns navegadores não abre com ela.
      { source: "/((?!comprovantes/[^/]+/pdf).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
