// O que é: o formulário e as linhas da tabela de temporadas.
// Onde é usado: admin/tarifas/page.tsx.

"use client";

import { useEffect, useState } from "react";
import { formatarData } from "@/lib/datas";
import { formatarBRL } from "@/lib/dinheiro";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { Botao, BotaoEnviar } from "@/ui/botao";
import { CampoForm } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import { excluirTemporadaAcao, salvarTemporadaAcao } from "./actions";

type CategoriaTarifa = { id: string; nome: string; valorBase: number };
type Temporada = {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  valores: { categoriaId: string; valor: number }[];
};

// Campos da temporada, com uma diária opcional por categoria.
export function FormularioTemporada({
  categorias,
  temporada,
  aoSalvar,
}: {
  categorias: CategoriaTarifa[];
  temporada?: Temporada;
  aoSalvar?: () => void;
}) {
  const { resultado: r, enviando, form } = useFormulario(salvarTemporadaAcao, { limparAoSalvar: !temporada });
  useEffect(() => {
    if (r?.ok) aoSalvar?.();
  }, [r, aoSalvar]);
  const valorAtual = (id: string) => temporada?.valores.find((v) => v.categoriaId === id)?.valor;
  return (
    <form {...form} className="max-w-3xl space-y-3">
      <AvisoResultado resultado={r} sucesso={temporada ? undefined : "Temporada criada."} />
      {temporada && <input type="hidden" name="id" value={temporada.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoForm
          rotulo="Nome da temporada"
          name="nome"
          defaultValue={temporada?.nome}
          erro={erroDoCampo(r, "nome")}
          required
        />
        <CampoForm rotulo="Início" name="inicio" type="date" defaultValue={temporada?.inicio} erro={erroDoCampo(r, "inicio")} required />
        <CampoForm rotulo="Fim" name="fim" type="date" defaultValue={temporada?.fim} erro={erroDoCampo(r, "fim")} required />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {categorias.map((c) => {
          const valor = valorAtual(c.id);
          return (
            <CampoForm
              key={c.id}
              rotulo={`Diária ${c.nome}`}
              name={`valor_${c.id}`}
              inputMode="decimal"
              defaultValue={valor === undefined ? undefined : formatarBRL(valor)}
              ajuda={`Em branco, usa a diária base de ${formatarBRL(c.valorBase)}.`}
              erro={erroDoCampo(r, `valor_${c.id}`)}
            />
          );
        })}
      </div>
      {erroDoCampo(r, "valores") && <p className="text-sm text-perigo">{erroDoCampo(r, "valores")}</p>}
      <BotaoEnviar enviando={enviando}>{temporada ? "Salvar temporada" : "Criar temporada"}</BotaoEnviar>
    </form>
  );
}

// Uma linha da tabela, com as opções de editar e excluir para quem pode alterar.
export function LinhaTemporada({
  temporada,
  categorias,
  podeEditar,
}: {
  temporada: Temporada;
  categorias: CategoriaTarifa[];
  podeEditar: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const excluir = useFormulario(excluirTemporadaAcao);
  const nomeDa = (id: string) => categorias.find((c) => c.id === id)?.nome ?? "Categoria removida";
  return (
    <>
      <tr>
        <td className="font-medium">{temporada.nome}</td>
        <td className="whitespace-nowrap">
          {formatarData(temporada.inicio)} a {formatarData(temporada.fim)}
        </td>
        <td>
          {temporada.valores.length === 0 ? (
            <span className="text-tinta-suave">Todas as categorias na diária base</span>
          ) : (
            <ul>
              {temporada.valores.map((v) => (
                <li key={v.categoriaId}>
                  {nomeDa(v.categoriaId)}: {formatarBRL(v.valor)}
                </li>
              ))}
            </ul>
          )}
        </td>
        {podeEditar && (
          <td>
            <div className="flex flex-wrap gap-2">
              <Botao variante="secundario" onClick={() => setEditando(!editando)}>
                {editando ? "Fechar" : "Editar"}
              </Botao>
              <form {...excluir.form}>
                <input type="hidden" name="id" value={temporada.id} />
                <Confirmar
                  rotulo="Excluir"
                  titulo={`Excluir a temporada ${temporada.nome}?`}
                  descricao="Reservas já feitas mantêm os valores. As novas passam a usar a diária base nesse período."
                  formulario={excluir.form.ref}
                  enviando={excluir.enviando}
                />
              </form>
            </div>
            <AvisoResultado resultado={excluir.resultado} />
          </td>
        )}
      </tr>
      {editando && (
        <tr>
          <td colSpan={4}>
            <FormularioTemporada categorias={categorias} temporada={temporada} aoSalvar={() => setEditando(false)} />
          </td>
        </tr>
      )}
    </>
  );
}
