// O que é: campos de formulário com rótulo, ajuda e erro.
// Onde é usado: formulários em src/app.

import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const ENTRADA =
  "mt-1 block w-full rounded border border-linha bg-superficie px-3 py-2 text-base sm:text-sm aria-invalid:border-perigo";

type Comum = { rotulo: string; erro?: string; ajuda?: string };

// Monta o rótulo, a ajuda e o erro em volta de um campo.
function Moldura({
  id,
  rotulo,
  erro,
  ajuda,
  children,
}: Comum & { id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {rotulo}
      </label>
      {children}
      {ajuda && !erro && <p className="mt-1 text-sm text-tinta-suave">{ajuda}</p>}
      {erro && (
        <p id={`${id}-erro`} className="mt-1 text-sm text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}

// Campo de texto, e-mail, senha, número ou horário.
export function CampoForm({
  rotulo,
  erro,
  ajuda,
  ...props
}: Comum & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <input
        id={id}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        className={ENTRADA}
        {...props}
      />
    </Moldura>
  );
}

// Campo de seleção em lista.
export function CampoSelecao({
  rotulo,
  erro,
  ajuda,
  children,
  ...props
}: Comum & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <select
        id={id}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        className={ENTRADA}
        {...props}
      >
        {children}
      </select>
    </Moldura>
  );
}

// Campo de texto com várias linhas.
export function CampoTexto({
  rotulo,
  erro,
  ajuda,
  ...props
}: Comum & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Moldura id={id} rotulo={rotulo} erro={erro} ajuda={ajuda}>
      <textarea
        id={id}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        className={ENTRADA}
        {...props}
      />
    </Moldura>
  );
}
