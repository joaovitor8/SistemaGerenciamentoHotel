// O que é: regras puras de documentos de hóspedes, sem acesso ao banco.
// Onde é usado: hospedes/service.ts e as telas de hóspedes.

// Deixa só os números do CPF.
export function normalizarCPF(texto: string): string {
  return texto.replace(/\D/g, "");
}

// Confere os dois dígitos verificadores do CPF.
export function validarCPF(texto: string): boolean {
  const cpf = normalizarCPF(texto);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (tamanho: number) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(cpf[i]) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

// Põe a pontuação em um CPF de 11 números. Outros documentos ficam como estão.
export function formatarCPF(doc: string): string {
  const m = /^(\d{3})(\d{3})(\d{3})(\d{2})$/.exec(doc);
  return m ? `${m[1]}.${m[2]}.${m[3]}-${m[4]}` : doc;
}

// Esconde parte do documento para mostrar em listas e fichas.
export function mascararDocumento(doc: string): string {
  if (/^\d{11}$/.test(doc)) return `***.${doc.slice(3, 6)}.${doc.slice(6, 9)}-**`;
  if (doc.length <= 4) return "*".repeat(doc.length);
  return "*".repeat(doc.length - 4) + doc.slice(-4);
}
