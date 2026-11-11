// O que é: regra pura da validade do link do hóspede.
// Onde é usado: qrcode/service.ts.

const PRAZO_MS = 30 * 86_400_000;

// O link vale enquanto não for revogado e até 30 dias depois do encerramento da reserva.
export function linkValido(l: { revogadoEm: Date | null; encerradaEm: Date | null }, agora: Date): boolean {
  if (l.revogadoEm) return false;
  return !l.encerradaEm || agora.getTime() <= l.encerradaEm.getTime() + PRAZO_MS;
}
