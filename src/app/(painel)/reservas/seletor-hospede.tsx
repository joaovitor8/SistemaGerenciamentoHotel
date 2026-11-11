// O que é: campo de busca para escolher o hóspede titular, com cadastro rápido.
// Onde é usado: formulário de nova reserva e de chegada sem reserva.

"use client";

import { useEffect, useState, useTransition } from "react";
import { Botao } from "@/ui/botao";
import { buscarHospedesAcao, criarHospedeRapidoAcao } from "./actions";

type Opcao = { id: string; nome: string; documento: string | null };

// Busca enquanto a pessoa digita e guarda o hóspede escolhido no campo "titularId".
export function SeletorHospede({ podeCriar, erro }: { podeCriar: boolean; erro?: string }) {
  const [termo, setTermo] = useState("");
  const [opcoes, setOpcoes] = useState<Opcao[]>([]);
  const [escolhido, setEscolhido] = useState<{ id: string; nome: string } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();

  useEffect(() => {
    if (escolhido || termo.trim().length < 2) return;
    const espera = setTimeout(() => {
      iniciar(async () => {
        const r = await buscarHospedesAcao(termo);
        if (r.ok) setOpcoes(r.dados);
      });
    }, 250);
    return () => clearTimeout(espera);
  }, [termo, escolhido]);

  // Cria o hóspede com o nome digitado e já o escolhe.
  function cadastrar() {
    iniciar(async () => {
      const r = await criarHospedeRapidoAcao(termo.trim());
      if (r.ok) setEscolhido(r.dados);
      else setFalha(r.mensagem);
    });
  }

  const visiveis = termo.trim().length < 2 ? [] : opcoes;

  if (escolhido)
    return (
      <div>
        <input type="hidden" name="titularId" value={escolhido.id} />
        <p className="text-sm font-medium">Hóspede: {escolhido.nome}</p>
        <button
          type="button"
          onClick={() => {
            setEscolhido(null);
            setTermo("");
          }}
          className="mt-1 min-h-11 text-sm underline sm:min-h-0"
        >
          Trocar hóspede
        </button>
      </div>
    );

  return (
    <div>
      <input type="hidden" name="titularId" value="" />
      <label htmlFor="busca-hospede" className="block text-sm font-medium">
        Buscar hóspede
      </label>
      <input
        id="busca-hospede"
        value={termo}
        onChange={(e) => setTermo(e.target.value)}
        placeholder="Nome, CPF ou passaporte"
        autoComplete="off"
        aria-invalid={erro ? true : undefined}
        className="mt-1 block w-full rounded border border-linha bg-superficie px-3 py-2 text-base sm:text-sm aria-invalid:border-perigo"
      />
      {erro && <p className="mt-1 text-sm text-perigo">{erro}</p>}
      {falha && <p className="mt-1 text-sm text-perigo">{falha}</p>}
      {buscando && <p className="mt-1 text-sm text-tinta-suave">Buscando...</p>}
      {visiveis.length > 0 && (
        <ul className="mt-2 divide-y divide-linha rounded border border-linha bg-superficie">
          {visiveis.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                aria-label={`Selecionar ${o.nome}`}
                onClick={() => setEscolhido(o)}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm hover:bg-papel"
              >
                <span>{o.nome}</span>
                <span className="text-tinta-suave">{o.documento ?? "Sem documento"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {podeCriar && termo.trim().length >= 2 && !buscando && (
        <Botao variante="secundario" className="mt-2" onClick={cadastrar}>
          Cadastrar &quot;{termo.trim()}&quot; como novo hóspede
        </Botao>
      )}
    </div>
  );
}
