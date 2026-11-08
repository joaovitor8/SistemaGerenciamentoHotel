// O que é: o formulário de cadastro e edição de hóspede, com os campos da FNRH.
// Onde é usado: hospedes/novo/page.tsx e hospedes/[id]/page.tsx.

"use client";

import type { Hospede } from "@/modules/hospedes/service";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { salvarHospedeAcao } from "./actions";

// Mostra os campos do hóspede. Sem hóspede, cadastra um novo.
export function FormularioHospede({ hospede }: { hospede?: Hospede }) {
  const { resultado: r, enviando, form } = useFormulario(salvarHospedeAcao);
  const erro = (campo: string) => erroDoCampo(r, campo);
  const valor = (campo: keyof Hospede) => (hospede?.[campo] as string | null | undefined) ?? "";
  return (
    <form {...form} className="max-w-3xl space-y-6">
      <AvisoResultado resultado={r} sucesso="Dados salvos." />
      {hospede && <input type="hidden" name="id" value={hospede.id} />}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-semibold">Identificação</legend>
        <div className="sm:col-span-2">
          <CampoForm rotulo="Nome completo" name="nome" defaultValue={valor("nome")} erro={erro("nome")} required />
        </div>
        <CampoForm
          rotulo="CPF"
          name="cpf"
          inputMode="numeric"
          placeholder={hospede?.cpf ?? ""}
          ajuda={hospede?.cpf ? "Deixe em branco para manter o atual." : "Obrigatório no check-in, se não houver passaporte."}
          erro={erro("cpf")}
        />
        <CampoForm
          rotulo="Passaporte"
          name="passaporte"
          placeholder={hospede?.passaporte ?? ""}
          ajuda={hospede?.passaporte ? "Deixe em branco para manter o atual." : "Para hóspedes estrangeiros."}
          erro={erro("passaporte")}
        />
        <CampoForm
          rotulo="Nacionalidade"
          name="nacionalidade"
          defaultValue={valor("nacionalidade") || "Brasil"}
          erro={erro("nacionalidade")}
          required
        />
        <CampoForm
          rotulo="Data de nascimento"
          name="nascimento"
          type="date"
          defaultValue={valor("nascimento")}
          erro={erro("nascimento")}
        />
        <CampoSelecao rotulo="Sexo" name="sexo" defaultValue={valor("sexo")}>
          <option value="">Não informado</option>
          <option>Feminino</option>
          <option>Masculino</option>
          <option>Outro</option>
        </CampoSelecao>
        <CampoForm rotulo="Profissão" name="profissao" defaultValue={valor("profissao")} />
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-semibold">Contato</legend>
        <CampoForm rotulo="Telefone" name="telefone" type="tel" defaultValue={valor("telefone")} />
        <CampoForm rotulo="E-mail" name="email" type="email" defaultValue={valor("email")} erro={erro("email")} />
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-semibold">Endereço e viagem</legend>
        <CampoForm rotulo="CEP" name="cep" inputMode="numeric" defaultValue={valor("cep")} />
        <CampoForm rotulo="Endereço" name="endereco" defaultValue={valor("endereco")} />
        <CampoForm rotulo="Cidade" name="cidade" defaultValue={valor("cidade")} />
        <CampoForm rotulo="UF" name="uf" maxLength={2} defaultValue={valor("uf")} erro={erro("uf")} />
        <CampoForm rotulo="País" name="pais" defaultValue={valor("pais")} />
        <CampoForm rotulo="Cidade de procedência" name="procedencia" defaultValue={valor("procedencia")} />
        <CampoForm rotulo="Próximo destino" name="destino" defaultValue={valor("destino")} />
      </fieldset>

      <BotaoEnviar enviando={enviando}>Salvar hóspede</BotaoEnviar>
    </form>
  );
}
