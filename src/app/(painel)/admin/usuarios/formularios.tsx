// O que é: os formulários da página de usuários.
// Onde é usado: admin/usuarios/page.tsx.

"use client";

import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoSelecao } from "@/ui/campo";
import { Confirmar } from "@/ui/confirmar";
import { useFormulario } from "@/ui/formulario";
import {
  alternarAtivoAcao,
  criarUsuarioAcao,
  mudarPerfilAcao,
  senhaTemporariaAcao,
} from "./actions";

// Perfil mostrado nas listas de seleção.
type Perfil = { id: string; nome: string };

// Monta o aviso com a senha temporária.
function senhaGerada(d: { senha: string }) {
  return (
    <>
      Senha temporária: <strong className="select-all break-all">{d.senha}</strong>. Ela só aparece
      agora. A pessoa cria a própria senha no primeiro acesso.
    </>
  );
}

// Formulário para criar um usuário.
export function FormularioNovoUsuario({ perfis }: { perfis: Perfil[] }) {
  const { resultado: r, enviando, form } = useFormulario(criarUsuarioAcao, { limparAoSalvar: true });
  return (
    <form {...form} className="mb-8 max-w-3xl space-y-3">
      <h2 className="text-lg font-semibold">Novo usuário</h2>
      <AvisoResultado resultado={r} sucesso={senhaGerada} />
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoForm rotulo="Nome" name="nome" erro={erroDoCampo(r, "nome")} required />
        <CampoForm rotulo="E-mail" name="email" type="email" erro={erroDoCampo(r, "email")} required />
        <CampoSelecao rotulo="Perfil" name="perfilId" defaultValue="" erro={erroDoCampo(r, "perfilId")} required>
          <option value="" disabled>
            Selecione
          </option>
          {perfis.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </CampoSelecao>
      </div>
      <BotaoEnviar enviando={enviando}>Criar usuário</BotaoEnviar>
    </form>
  );
}

// Botões da linha: mudar perfil, gerar senha e desativar ou reativar.
export function AcoesUsuario({
  usuario,
  perfis,
}: {
  usuario: { id: string; nome: string; ativo: boolean; perfilId: string };
  perfis: Perfil[];
}) {
  // Se a mudança for recusada, a seleção volta ao perfil que continua valendo.
  const perfil = useFormulario(mudarPerfilAcao, { limparAoFalhar: true });
  const ativo = useFormulario(alternarAtivoAcao);
  const senha = useFormulario(senhaTemporariaAcao);
  return (
    <div className="space-y-2">
      <AvisoResultado resultado={perfil.resultado} sucesso="Perfil alterado." />
      <AvisoResultado resultado={ativo.resultado} />
      <AvisoResultado resultado={senha.resultado} sucesso={senhaGerada} />
      <div className="flex flex-wrap items-end gap-2">
        <form {...perfil.form} className="flex items-end gap-2">
          <input type="hidden" name="id" value={usuario.id} />
          <select
            key={usuario.perfilId}
            aria-label={`Perfil de ${usuario.nome}`}
            name="perfilId"
            defaultValue={usuario.perfilId}
            className="min-h-11 rounded border border-linha bg-superficie px-2 text-sm sm:min-h-9"
          >
            {perfis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          <BotaoEnviar variante="secundario" enviando={perfil.enviando}>
            Mudar perfil
          </BotaoEnviar>
        </form>
        <form {...senha.form}>
          <input type="hidden" name="id" value={usuario.id} />
          <Confirmar
            rotulo="Gerar senha temporária"
            titulo={`Gerar senha temporária para ${usuario.nome}?`}
            descricao="A senha atual deixa de funcionar e a pessoa sai do sistema em todos os aparelhos."
            formulario={senha.form.ref}
            enviando={senha.enviando}
          />
        </form>
        <form {...ativo.form}>
          <input type="hidden" name="id" value={usuario.id} />
          <input type="hidden" name="ativo" value={String(usuario.ativo)} />
          {usuario.ativo ? (
            <Confirmar
              rotulo="Desativar"
              titulo={`Desativar ${usuario.nome}?`}
              descricao="A pessoa sai do sistema na hora e não consegue entrar até ser reativada. O histórico é mantido."
              formulario={ativo.form.ref}
              enviando={ativo.enviando}
            />
          ) : (
            <BotaoEnviar variante="secundario" enviando={ativo.enviando}>
              Reativar
            </BotaoEnviar>
          )}
        </form>
      </div>
    </div>
  );
}
