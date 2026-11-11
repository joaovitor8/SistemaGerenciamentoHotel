// O que é: tela de erro para quando nem a estrutura principal consegue abrir.
// Onde é usado: o Next.js mostra automaticamente nesse caso.

"use client";

// Mostra a mensagem de erro e o código para o suporte.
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
