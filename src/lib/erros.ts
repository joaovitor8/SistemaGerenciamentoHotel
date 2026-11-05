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

export class ErroPermissao extends Error {
  constructor(mensagem = "Você não tem permissão para esta ação.") {
    super(mensagem);
    this.name = "ErroPermissao";
  }
}

export class ErroNaoEncontrado extends Error {
  constructor(public readonly entidade: string) {
    super(`${entidade} não encontrado.`);
    this.name = "ErroNaoEncontrado";
  }
}

export class ErroValidacao extends Error {
  constructor(public readonly campos: Record<string, string>) {
    super("Verifique os campos informados.");
    this.name = "ErroValidacao";
  }
}
