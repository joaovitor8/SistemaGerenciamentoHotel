// O que é: o formulário e as linhas da tabela de quartos.
// Onde é usado: admin/quartos/page.tsx.

"use client";

import { useEffect, useState } from "react";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { salvarQuartoAcao } from "./actions";

type OpcaoCategoria = { id: string; nome: string };
type QuartoLinha = {
  id: string;
  numero: string;
  categoriaId: string;
  categoria: string;
  situacao: "livre" | "limpeza";
  ativo: boolean;
};

// Campos do quarto. Sem quarto, cria um novo.
export function FormularioQuarto({
  categorias,
  quarto,
  aoSalvar,
}: {
  categorias: OpcaoCategoria[];
  quarto?: QuartoLinha;
  aoSalvar?: () => void;
}) {
  const { resultado: r, enviando, form } = useFormulario(salvarQuartoAcao, { limparAoSalvar: !quarto });
  useEffect(() => {
    if (r?.ok) aoSalvar?.();
  }, [r, aoSalvar]);
  return (
    <form {...form} className="max-w-2xl space-y-3">
      <AvisoResultado resultado={r} sucesso={quarto ? undefined : "Quarto criado."} />
      {quarto && <input type="hidden" name="id" value={quarto.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoForm rotulo="Número" name="numero" defaultValue={quarto?.numero} erro={erroDoCampo(r, "numero")} required />
        <CampoSelecao
          rotulo="Categoria"
          name="categoriaId"
          defaultValue={quarto?.categoriaId ?? ""}
          erro={erroDoCampo(r, "categoriaId")}
          required
        >
          <option value="" disabled>
            Selecione
          </option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </CampoSelecao>
      </div>
      {quarto && (
        <label className="flex min-h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={quarto.ativo} className="size-4 accent-pinho" />
          Quarto ativo
        </label>
      )}
      <BotaoEnviar enviando={enviando}>{quarto ? "Salvar quarto" : "Criar quarto"}</BotaoEnviar>
    </form>
  );
}

// Uma linha da tabela, que vira formulário ao clicar em Editar.
export function LinhaQuarto({ quarto, categorias }: { quarto: QuartoLinha; categorias: OpcaoCategoria[] }) {
  const [editando, setEditando] = useState(false);
  return (
    <>
      <tr>
        <td className="font-medium">{quarto.numero}</td>
        <td>{quarto.categoria}</td>
        <td>{quarto.situacao === "limpeza" ? "Em limpeza" : "Livre"}</td>
        <td>{quarto.ativo ? "Ativo" : "Inativo"}</td>
        <td>
          <Botao variante="secundario" onClick={() => setEditando(!editando)}>
            {editando ? "Fechar" : "Editar"}
          </Botao>
        </td>
      </tr>
      {editando && (
        <tr>
          <td colSpan={5}>
            <FormularioQuarto categorias={categorias} quarto={quarto} aoSalvar={() => setEditando(false)} />
          </td>
        </tr>
      )}
    </>
  );
}
