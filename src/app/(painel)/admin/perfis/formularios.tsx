// O que é: os formulários e cartões de perfil.
// Onde é usado: admin/perfis/page.tsx.

"use client";

import { useEffect, useId, useState } from "react";
import { GRUPOS_PERMISSOES, type Permissao } from "@/modules/acesso/permissoes";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { excluirPerfilAcao, salvarPerfilAcao } from "./actions";

// Dados de um perfil na tela.
type Perfil = { id: string; nome: string; sistema: boolean; permissoes: Permissao[] };

// Formulário com o nome e as permissões, para criar ou editar.
function FormularioPerfil({ perfil, aoSalvar }: { perfil?: Perfil; aoSalvar: () => void }) {
  const { resultado: r, enviando, form } = useFormulario(salvarPerfilAcao);
  useEffect(() => {
    if (r?.ok) aoSalvar();
  }, [r, aoSalvar]);
  return (
    <form {...form} className="mt-3 space-y-4">
      <AvisoResultado resultado={r} />
      {perfil && <input type="hidden" name="id" value={perfil.id} />}
      <div className="max-w-sm">
        <CampoForm
          rotulo="Nome do perfil"
          name="nome"
          defaultValue={perfil?.nome}
          erro={erroDoCampo(r, "nome")}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {GRUPOS_PERMISSOES.map((g) => (
          <fieldset key={g.grupo}>
            <legend className="text-sm font-semibold">{g.grupo}</legend>
            {g.itens.map((i) => (
              <label key={i.codigo} className="mt-1 flex min-h-8 items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  name="permissoes"
                  value={i.codigo}
                  defaultChecked={perfil?.permissoes.includes(i.codigo)}
                  className="mt-0.5 size-4 accent-pinho"
                />
                {i.rotulo}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <BotaoEnviar enviando={enviando}>Salvar perfil</BotaoEnviar>
    </form>
  );
}

// Botão que abre o formulário de novo perfil.
export function NovoPerfil() {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <Botao onClick={() => setAberto(true)}>Novo perfil</Botao>;
  return (
    <section className="w-full rounded border border-linha bg-superficie p-4">
      <h2 className="text-lg font-semibold">Novo perfil</h2>
      <FormularioPerfil aoSalvar={() => setAberto(false)} />
    </section>
  );
}

// Mostra um perfil, com as opções de editar e excluir.
export function CartaoPerfil({ perfil }: { perfil: Perfil }) {
  const id = useId();
  const [editando, setEditando] = useState(false);
  const excluir = useFormulario(excluirPerfilAcao);
  return (
    <section aria-labelledby={id} className="border-t border-linha py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id={id} className="text-lg font-semibold">
            {perfil.nome}
          </h2>
          <p className="text-sm text-tinta-suave">
            {perfil.sistema
              ? "Acesso total. Este perfil não pode ser alterado."
              : `${perfil.permissoes.length} permissões`}
          </p>
        </div>
        {!perfil.sistema && (
          <div className="flex gap-2">
            <Botao variante="secundario" onClick={() => setEditando(!editando)}>
              {editando ? "Fechar" : "Editar"}
            </Botao>
            <form {...excluir.form}>
              <input type="hidden" name="id" value={perfil.id} />
              <Confirmar
                rotulo="Excluir"
                titulo={`Excluir o perfil ${perfil.nome}?`}
                descricao="Esta ação não pode ser desfeita. Só perfis sem usuários podem ser excluídos."
                formulario={excluir.form.ref}
                enviando={excluir.enviando}
              />
            </form>
          </div>
        )}
      </div>
      <div className="mt-2">
        <AvisoResultado resultado={excluir.resultado} />
      </div>
      {editando && <FormularioPerfil perfil={perfil} aoSalvar={() => setEditando(false)} />}
    </section>
  );
}
