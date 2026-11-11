// O que é: o formulário dos dados do hotel.
// Onde é usado: admin/hotel/page.tsx.

"use client";

import type { Hotel } from "@/modules/hotel/service";
import { AvisoResultado, erroDoCampo } from "@/ui/aviso";
import { BotaoEnviar } from "@/ui/botao";
import { CampoForm, CampoTexto } from "@/ui/campo";
import { useFormulario } from "@/ui/formulario";
import { salvarHotelAcao } from "./actions";

// Mostra e permite editar os dados do hotel.
export function FormularioHotel({ hotel }: { hotel: Hotel }) {
  const { resultado: r, enviando, form } = useFormulario(salvarHotelAcao);
  return (
    <form {...form} className="max-w-xl space-y-4">
      <AvisoResultado resultado={r} sucesso="Dados salvos." />
      <CampoForm rotulo="Nome do hotel" name="nome" defaultValue={hotel.nome} erro={erroDoCampo(r, "nome")} required />
      <CampoForm rotulo="CNPJ ou CPF" name="documento" defaultValue={hotel.documento} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm rotulo="Telefone" name="telefone" defaultValue={hotel.telefone} />
        <CampoForm rotulo="E-mail do hotel" name="email" type="email" defaultValue={hotel.email} />
      </div>
      <CampoForm rotulo="Endereço" name="endereco" defaultValue={hotel.endereco} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm
          rotulo="Horário de check-in"
          name="horarioCheckin"
          type="time"
          defaultValue={hotel.horarioCheckin}
          erro={erroDoCampo(r, "horarioCheckin")}
          required
        />
        <CampoForm
          rotulo="Horário de check-out"
          name="horarioCheckout"
          type="time"
          defaultValue={hotel.horarioCheckout}
          erro={erroDoCampo(r, "horarioCheckout")}
          required
        />
      </div>
      <CampoTexto rotulo="Regras do hotel" name="regras" rows={4} defaultValue={hotel.regras} ajuda="Aparecem na página do hóspede." />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoForm rotulo="Rede Wi-Fi" name="wifiRede" defaultValue={hotel.wifiRede} />
        <CampoForm
          rotulo="Senha do Wi-Fi"
          name="wifiSenha"
          defaultValue={hotel.wifiSenha}
          autoComplete="off"
          ajuda="O hóspede só vê durante a estadia."
        />
      </div>
      <CampoForm
        rotulo="Prazo de guarda dos dados (anos)"
        name="prazoGuardaAnos"
        type="number"
        min={1}
        defaultValue={hotel.prazoGuardaAnos}
        erro={erroDoCampo(r, "prazoGuardaAnos")}
        ajuda="Depois desse prazo, os cadastros ficam disponíveis para anonimização."
        required
      />
      <BotaoEnviar enviando={enviando}>Salvar dados</BotaoEnviar>
    </form>
  );
}
