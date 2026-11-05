// O que é: os tipos de erro do sistema.
// Onde é usado: lançados pelos serviços e traduzidos para a tela por src/lib/acao.ts.

// Uma regra foi violada, como e-mail repetido. A mensagem vai para a tela.
export class ErroNegocio extends Error {
  constructor(
    public readonly codigo: string,
    mensagem: string,
    public readonly link?: string,
  ) {
    super(mensagem);
    this.name = "ErroNegocio";
  }
}

// O usuário não tem permissão para a ação.
export class ErroPermissao extends Error {
  constructor(mensagem = "Você não tem permissão para esta ação.") {
    super(mensagem);
    this.name = "ErroPermissao";
  }
}

// O registro procurado não existe.
export class ErroNaoEncontrado extends Error {
  constructor(public readonly entidade: string) {
    super(`${entidade} não encontrado.`);
    this.name = "ErroNaoEncontrado";
  }
}

// Algum campo está inválido. Guarda a mensagem de cada campo.
export class ErroValidacao extends Error {
  constructor(public readonly campos: Record<string, string>) {
    super("Verifique os campos informados.");
    this.name = "ErroValidacao";
  }
}
