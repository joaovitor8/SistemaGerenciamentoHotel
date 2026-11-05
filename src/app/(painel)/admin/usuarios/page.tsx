// O que é: a página de usuários.
// Onde é usado: rota /admin/usuarios.

import { listarPerfis, listarUsuarios } from "@/modules/acesso/gestao";
import { obterAtor } from "@/modules/acesso/sessao-next";
import { AcessoNegado, CabecalhoPagina, Tabela } from "@/ui/pagina";
import { AcoesUsuario, FormularioNovoUsuario } from "./formularios";

export const metadata = { title: "Usuários" };

// Confere a permissão e lista os usuários.
export default async function PaginaUsuarios() {
  const ator = await obterAtor();
  if (!ator.permissoes.has("usuarios.gerenciar")) return <AcessoNegado />;
  const [lista, perfis] = await Promise.all([listarUsuarios(ator), listarPerfis(ator)]);
  const opcoes = perfis.map((p) => ({ id: p.id, nome: p.nome }));
  return (
    <>
      <CabecalhoPagina titulo="Usuários" descricao="Quem acessa o sistema e com qual perfil." />
      <FormularioNovoUsuario perfis={opcoes} />
      <Tabela>
        <thead>
          <tr>
            <th>Nome</th>
            <th>E-mail</th>
            <th>Perfil</th>
            <th>Situação</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((u) => (
            <tr key={u.id}>
              <td>{u.nome}</td>
              <td>{u.email}</td>
              <td>{u.perfil}</td>
              <td>{u.ativo ? "Ativo" : "Desativado"}</td>
              <td>
                <AcoesUsuario usuario={u} perfis={opcoes} />
              </td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </>
  );
}
