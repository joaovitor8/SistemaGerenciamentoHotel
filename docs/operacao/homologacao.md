# Roteiro de homologação

Checklist para o hotel testar o sistema antes de usar de verdade. Use o ambiente de homologação, que tem dados fictícios (Pousada Mar Azul, quartos 101 a 104, 201 a 203, 301, 302 e 401). Há um usuário de cada perfil, descrito no topo de `src/lib/db/seed-homologacao.ts`.

Marque cada item com **OK** ou anote o problema. Para cada problema, anote também a tela, o que foi feito e o que apareceu. Uma foto da tela ajuda.

**Quem testou:** ______________________ **Data:** ___/___/______

## 1. Ciclo completo, da reserva ao comprovante

Faça uma vez **no computador** e uma vez **no celular**.

| # | Passo | Computador | Celular |
|---|---|---|---|
| 1.1 | Cadastrar um hóspede novo (Hóspedes → Novo hóspede) | | |
| 1.2 | Criar uma reserva pelo Mapa, clicando em um dia livre de um quarto | | |
| 1.3 | Confirmar a reserva | | |
| 1.4 | Fazer o check-in, incluindo um acompanhante | | |
| 1.5 | Lançar um extra (frigobar) na conta | | |
| 1.6 | Registrar um pagamento em PIX e outro em dinheiro, conferindo o troco | | |
| 1.7 | Registrar um pagamento no crédito em 3x e ver as parcelas em Financeiro → Parcelas | | |
| 1.8 | Emitir o comprovante e o extrato, e abrir o PDF | | |
| 1.9 | Ler o QR Code do comprovante com o celular: abre a página do hóspede sem login, com o primeiro nome, o quarto e o saldo | | |
| 1.10 | Fazer o check-out com a conta zerada; o quarto vai para "Em limpeza" | | |

## 2. Reserva em duplicidade

| # | Passo | Resultado |
|---|---|---|
| 2.1 | Duas pessoas, em dois aparelhos, abrem a Nova reserva para o **mesmo quarto e as mesmas datas** e clicam em "Criar reserva" ao mesmo tempo. Só uma reserva é criada; a outra pessoa vê uma mensagem dizendo que o quarto já está reservado | |
| 2.2 | Tentar mudar as datas de uma reserva para cima de outra no mesmo quarto. O sistema recusa e mostra qual reserva está no caminho | |

## 3. Caixa e relatórios batem com os lançamentos

| # | Passo | Resultado |
|---|---|---|
| 3.1 | Abrir o caixa com um valor inicial | |
| 3.2 | Receber um pagamento em dinheiro, fazer uma sangria e pagar uma despesa com dinheiro do caixa | |
| 3.3 | Contar a gaveta e fechar o caixa: o "Esperado" é o valor inicial + recebimentos − sangria − despesa | |
| 3.4 | Em Relatórios → Movimentações financeiras, do dia: as entradas por forma batem com os pagamentos feitos | |
| 3.5 | Em Relatórios → Turnos de caixa: o turno aparece com o esperado, o contado e a diferença do fechamento | |
| 3.6 | Exportar um relatório em CSV e abrir no Excel: acentos e colunas corretos | |
| 3.7 | Fazer um estorno com motivo e conferir que ele aparece abatido no relatório | |

## 4. Cada perfil só vê o que pode

Entre com um usuário de cada perfil (crie em Administração → Usuários).

| # | Perfil | O que conferir | Resultado |
|---|---|---|---|
| 4.1 | Recepção | Faz reservas, check-in, check-out e pagamentos. **Não** vê estorno, receita no início, relatórios financeiros nem Administração | |
| 4.2 | Governança | Vê só Quartos; marca quarto como limpo pelo celular | |
| 4.3 | Financeiro | Vê caixa, despesas, parcelas e relatórios financeiros | |
| 4.4 | Gerente | Vê tudo da operação, faz estornos e descontos, vê auditoria e LGPD | |
| 4.5 | Administrador | Gerencia usuários, perfis e dados do hotel | |

## 5. QR Codes

| # | Passo | Resultado |
|---|---|---|
| 5.1 | Imprimir a folha em Cadastro de quartos → "Imprimir QR Codes das portas" | |
| 5.2 | Ler o QR de uma porta **sem estar logado**: vai para a tela de entrada sem mostrar nada do quarto | |
| 5.3 | Entrar e ler de novo: abre o cartão daquele quarto, com as ações de limpeza | |
| 5.4 | Revogar o link do hóspede na ficha da reserva: o QR do comprovante antigo passa a mostrar "Link indisponível" | |

## 6. Backup

| # | Passo | Resultado |
|---|---|---|
| 6.1 | No dia seguinte à instalação, o backup das 03:00 está no armazenamento externo | |
| 6.2 | A restauração de um backup real foi feita em outra máquina e os totais bateram (ver `docs/operacao/restauracao.md`) | |

## Resultado

- [ ] Aprovado para produção
- [ ] Aprovado com ajustes (listar abaixo)
- [ ] Reprovado

Ajustes pedidos:

1.
2.
3.
