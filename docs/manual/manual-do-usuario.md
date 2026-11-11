# Manual do sistema do hotel

Guia rápido das tarefas do dia a dia. O menu fica à esquerda no computador e no botão "Abrir menu" no celular. Cada pessoa vê só as áreas liberadas para o seu perfil.

## Entrar e sair

- Abra o endereço do sistema e entre com seu e-mail e senha.
- No primeiro acesso, o sistema pede para trocar a senha temporária.
- Para sair, use "Sair" no fim do menu. Em computador compartilhado, sempre saia.
- Esqueceu a senha? Peça ao administrador uma senha temporária.

## Início do dia

A tela inicial mostra o resumo de hoje: ocupação, chegadas, saídas, quartos por situação e limpezas pendentes. Saídas atrasadas aparecem em vermelho. Clique em um nome para abrir a reserva.

## Cadastrar um hóspede

1. Menu **Hóspedes** → **Novo hóspede**.
2. Preencha o nome completo e a nacionalidade. O CPF (ou passaporte) pode ficar para o check-in.
3. Clique em **Salvar hóspede**.

Se o CPF já existir, o sistema mostra um link para o cadastro que já está lá. Use esse cadastro em vez de criar outro.

## Fazer uma reserva

1. Menu **Mapa**. Cada linha é um quarto e cada coluna é um dia.
2. Clique no dia de entrada em um quarto livre.
3. Escolha o hóspede, confira a saída e o número de hóspedes, e clique em **Criar reserva**.
4. Quando o hóspede confirmar, abra a reserva e clique em **Confirmar reserva**.

O valor das diárias é calculado pela categoria do quarto e pelas temporadas. Se alguém tentar reservar o mesmo quarto nas mesmas datas, o sistema recusa e mostra a reserva que já existe.

## Fazer o check-in

1. Abra a reserva (pelo Mapa, pela lista de Reservas ou pela tela inicial).
2. Confira o documento do hóspede e inclua os acompanhantes.
3. Clique em **Fazer check-in**. O quarto passa a aparecer como **Ocupado**.

Hóspede sem reserva? Em **Quartos**, use **Chegada sem reserva** no quarto disponível.

## Lançar extras e receber pagamentos

Na reserva, na parte **Conta**:

- **Extra** (frigobar, serviço, multa): preencha a descrição e o valor e clique em **Lançar extra**.
- **Pagamento:** escolha a forma de pagamento, confira o valor e clique em **Registrar pagamento**.
  - Em **dinheiro**, digite quanto o hóspede entregou em "Recebido do hóspede" para ver o troco. Só o valor da conta é registrado.
  - No **crédito**, informe as parcelas e, se quiser, a taxa da maquininha para prever o valor líquido.
- Pagamento em dinheiro precisa do caixa aberto (veja "Caixa").

## Emitir comprovante

Na conta da reserva:

- **Emitir comprovante**, ao lado de um pagamento, gera o comprovante daquele pagamento.
- **Emitir extrato** gera o extrato completo da conta.

O PDF abre para imprimir ou enviar. A partir da segunda abertura, ele sai marcado como "2ª via". O comprovante não tem valor fiscal e traz um QR Code para o hóspede acompanhar a conta pelo celular.

## Fazer o check-out

1. Abra a reserva e confira o **Saldo** da conta.
2. Receba o que faltar. Se o hóspede pagou a mais, faça a devolução por estorno (veja abaixo).
3. Clique em **Fazer check-out**. O quarto vai para **Em limpeza**.

Se o hóspede sair antes, as noites não usadas saem da conta.

## Limpeza dos quartos (governança)

Menu **Quartos**: cada quarto aparece em um cartão com a situação de hoje.

- Terminou a limpeza? Clique em **Marcar como limpo**.
- Quarto precisa de limpeza? Clique em **Precisa de limpeza**.
- Manutenção: use **Bloquear**, informe o período e o motivo.

O QR Code colado na porta abre direto o cartão daquele quarto, depois de entrar no sistema.

## Cancelar uma reserva ou marcar não comparecimento

Na reserva, use **Cancelar reserva** e informe o motivo, ou **Não compareceu** a partir do dia da entrada. As diárias saem da conta. Se houver multa, lance como extra. Se houver devolução, faça um estorno.

## Estorno (devolução)

Só gerente e financeiro. Na conta, ao lado do pagamento, clique em **Estornar**, informe o valor e o motivo, e confirme. O pagamento original continua no histórico, e o estorno fica registrado na auditoria. Em dinheiro, o valor sai do caixa. No crédito parcelado, o estorno é sempre do valor total.

## Caixa

Menu **Financeiro → Caixa**. O caixa é o dinheiro físico da recepção.

- **Abrir:** informe o valor que está na gaveta e clique em **Abrir caixa**.
- **Sangria** (tirar dinheiro, por exemplo para o cofre) e **reforço** (colocar troco): informe o valor e o motivo.
- **Fechar:** conte a gaveta, digite em "Valor contado" e clique em **Fechar caixa**. O sistema mostra a diferença entre o esperado e o contado.

## Despesas

Menu **Financeiro → Despesas**. Crie as categorias uma vez (por exemplo, Lavanderia). Registre cada despesa como **a pagar** ou **paga**. Se pagou com dinheiro da gaveta, marque "Pago com dinheiro do caixa": o valor sai do caixa aberto.

## Parcelas do cartão

Menu **Financeiro → Parcelas**. Lista o que a operadora ainda vai repassar. Quando o dinheiro cair na conta do hotel, marque as parcelas, informe a data e clique em **Dar baixa nas selecionadas**.

## Relatórios

Menu **Relatórios**. Escolha o relatório, informe o período e clique em **Filtrar**. Use **Exportar CSV** para abrir no Excel, ou **Imprimir**.

## Pedido de dados de um hóspede (LGPD)

Só gerente e administrador. Na ficha do hóspede, em **Privacidade (LGPD)**:

- **Exportar dados** baixa tudo o que o hotel guarda dele.
- **Anonimizar** apaga os dados pessoais para sempre. Os valores continuam nos relatórios. Não é possível anonimizar quem está hospedado, tem reserva por vir ou tem saldo em aberto.

Em **Administração → LGPD** aparecem os hóspedes que passaram do prazo de guarda (5 anos desde a última saída).

## Administração

Só administrador:

- **Usuários:** cria contas com uma senha temporária. A pessoa troca no primeiro acesso.
- **Perfis:** define o que cada perfil pode fazer.
- **Dados do hotel:** nome, contatos, horários, regras e Wi-Fi que aparecem para o hóspede.
- **Auditoria:** histórico de estornos, descontos, fechamentos, mudanças de usuários e anonimizações.
