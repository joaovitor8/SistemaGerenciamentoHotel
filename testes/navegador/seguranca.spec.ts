// O que é: confere os cabeçalhos de segurança que o servidor manda em toda página.
// Onde é usado: "npm run test:e2e".

import { expect, test } from "@playwright/test";

test("páginas saem com cabeçalhos de segurança", async ({ request }) => {
  for (const rota of ["/login", "/r/token-qualquer"]) {
    const h = (await request.get(rota)).headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
  }
});

test("o PDF do comprovante não leva CSP, mas leva os outros cabeçalhos", async ({ request }) => {
  const h = (await request.get("/comprovantes/00000000-0000-0000-0000-000000000000/pdf", { maxRedirects: 0 })).headers();
  expect(h["content-security-policy"]).toBeUndefined();
  expect(h["x-content-type-options"]).toBe("nosniff");
});
