// O que é: a ficha de um hóspede.
// Onde é usado: rota /hospedes/[id], aberta pela lista e pelos avisos de CPF repetido.

import { notFound } from "next/navigation";
import { formatarData, formatarDataHora } from "@/lib/datas";
import { ErroNaoEncontrado } from "@/lib/erros";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { obterHospede, type Hospede } from "@/modules/hospedes/service";
import { AcessoNegado, CabecalhoPagina } from "@/ui/pagina";
import { Anonimizar } from "../../admin/lgpd/formulario";
import { VerDocumento } from "../documento";
import { FormularioHospede } from "../formulario";

// Mostra os dados para quem só pode consultar.
function DadosHospede({ hospede }: { hospede: Hospede }) {
  const linhas: [string, string | null][] = [
    ["Nacionalidade", hospede.nacionalidade],
    ["Data de nascimento", hospede.nascimento && formatarData(hospede.nascimento)],
    ["Telefone", hospede.telefone],
    ["E-mail", hospede.email],
    ["Endereço", [hospede.endereco, hospede.cidade, hospede.uf].filter(Boolean).join(", ") || null],
    ["País", hospede.pais],
  ];
  return (
    <dl className="grid max-w-xl gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
      {linhas.map(([rotulo, valor]) => (
        <div key={rotulo} className="contents">
          <dt className="text-sm text-tinta-suave">{rotulo}</dt>
          <dd>{valor ?? "Não informado"}</dd>
        </div>
      ))}
    </dl>
  );
}

// Busca o hóspede e mostra o documento mascarado e os dados.
export default async function PaginaHospede({ params }: { params: Promise<{ id: string }> }) {
  const ator = await obterAtor();
  if (!ator.permissoes.has("hospedes.ver")) return <AcessoNegado />;
  const { id } = await params;
  let hospede: Hospede;
  try {
    hospede = await obterHospede(ator, id);
  } catch (erro) {
    if (erro instanceof ErroNaoEncontrado) notFound();
    throw erro;
  }
  return (
    <>
      <CabecalhoPagina titulo={hospede.nome} />
      <section className="mb-8 max-w-xl rounded border border-linha bg-superficie p-4">
        <h2 className="text-lg font-semibold">Documento</h2>
        <p className="mt-1">
          {hospede.cpf && <>CPF {hospede.cpf} </>}
          {hospede.passaporte && <>Passaporte {hospede.passaporte}</>}
          {!hospede.cpf && !hospede.passaporte && (
            <span className="text-tinta-suave">Sem documento. Será pedido no check-in.</span>
          )}
        </p>
        {(hospede.cpf || hospede.passaporte) && ator.permissoes.has("hospedes.ver_documento") && (
          <div className="mt-3">
            <VerDocumento hospedeId={hospede.id} />
          </div>
        )}
      </section>
      {hospede.anonimizadoEm ? (
        <p role="status" className="max-w-xl text-tinta-suave">
          Cadastro anonimizado em {formatarDataHora(hospede.anonimizadoEm)}. Os dados pessoais foram apagados.
        </p>
      ) : ator.permissoes.has("hospedes.editar") ? (
        <FormularioHospede hospede={hospede} />
      ) : (
        <DadosHospede hospede={hospede} />
      )}
      {!hospede.anonimizadoEm && ator.permissoes.has("hospedes.anonimizar") && (
        <section aria-labelledby="titulo-lgpd" className="mt-8 max-w-xl space-y-3 rounded border border-linha bg-superficie p-4">
          <h2 id="titulo-lgpd" className="text-lg font-semibold">
            Privacidade (LGPD)
          </h2>
          <p className="text-sm text-tinta-suave">
            A pedido do hóspede, baixe tudo o que o hotel guarda dele ou apague os dados pessoais.
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <a
              href={`/hospedes/${hospede.id}/exportar`}
              className="inline-flex min-h-11 items-center rounded border border-linha bg-superficie px-4 text-sm font-semibold hover:bg-papel sm:min-h-9"
            >
              Exportar dados
            </a>
            <Anonimizar hospedeId={hospede.id} />
          </div>
        </section>
      )}
    </>
  );
}
