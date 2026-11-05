"use client";

export default function ErroGlobal({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
        <h1>O sistema não abriu</h1>
        <p>Recarregue a página. Se continuar, informe ao suporte o código {error.digest ?? "indisponível"}.</p>
      </body>
    </html>
  );
}
