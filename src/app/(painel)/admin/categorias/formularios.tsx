// O que é: o formulário e as linhas da tabela de categorias.
// Onde é usado: admin/categorias/page.tsx.

"use client";

import { useEffect, useState } from "react";
import { formatarBRL } from "@/lib/dinheiro";
import type { Categoria } from "@/modules/quartos/service";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { salvarCategoriaAcao } from "./actions";

// Campos da categoria. Sem categoria, cria uma nova.
export function FormularioCategoria({
  categoria,
  aoSalvar,
}: {
  categoria?: Categoria;
  aoSalvar?: () => void;
}) {
  const { resultado: r, enviando, form } = useFormulario(salvarCategoriaAcao, {
    limparAoSalvar: !categoria,
  });
  useEffect(() => {
    if (r?.ok) aoSalvar?.();
  }, [r, aoSalvar]);
  return (
    <form {...form} className="max-w-3xl space-y-3">
      <AvisoResultado resultado={r} sucesso={categoria ? undefined : "Categoria criada."} />
      {categoria && <input type="hidden" name="id" value={categoria.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoForm rotulo="Nome" name="nome" defaultValue={categoria?.nome} erro={erroDoCampo(r, "nome")} required />
        <CampoForm
          rotulo="Capacidade"
          name="capacidade"
          type="number"
          min={1}
          defaultValue={categoria?.capacidade}
          ajuda="Número máximo de pessoas."
          erro={erroDoCampo(r, "capacidade")}
          required
        />
        <CampoForm
          rotulo="Diária base"
          name="valorBase"
          inputMode="decimal"
          placeholder="R$ 0,00"
          defaultValue={categoria && formatarBRL(categoria.valorBase)}
          erro={erroDoCampo(r, "valorBase")}
          required
        />
      </div>
      {categoria && (
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="ativa" defaultChecked={categoria.ativa} className="size-4 accent-pinho" />
          Categoria ativa
        </label>
      )}
      <BotaoEnviar enviando={enviando}>{categoria ? "Salvar categoria" : "Criar categoria"}</BotaoEnviar>
    </form>
  );
}

// Uma linha da tabela, que vira formulário ao clicar em Editar.
export function LinhaCategoria({ categoria }: { categoria: Categoria }) {
  const [editando, setEditando] = useState(false);
  return (
    <>
      <tr>
        <td>{categoria.nome}</td>
        <td>{categoria.capacidade}</td>
        <td>{formatarBRL(categoria.valorBase)}</td>
        <td>{categoria.ativa ? "Ativa" : "Inativa"}</td>
        <td>
          <Botao variante="secundario" onClick={() => setEditando(!editando)}>
            {editando ? "Fechar" : "Editar"}
          </Botao>
        </td>
      </tr>
      {editando && (
        <tr>
          <td colSpan={5}>
            <FormularioCategoria categoria={categoria} aoSalvar={() => setEditando(false)} />
          </td>
        </tr>
      )}
    </>
  );
}
