# Sistema de Gerenciamento de Hotel: especificação de design

**Data:** 2026-11-04
**Situação:** aguardando revisão

## 1. Objetivo

Sistema web para um hotel ou pousada real centralizar reservas, hospedagens, status dos quartos, financeiro e relatórios, reduzindo processos manuais. É usado pela equipe interna em computador, tablet e celular. Hóspedes só têm acesso a uma página de consulta por QR Code.

### Critérios de sucesso

- A recepção faz o ciclo completo, da reserva ao comprovante, em celular e computador.
- É impossível reservar o mesmo quarto em duplicidade, mesmo com salvamentos simultâneos.
- O fechamento de caixa e os relatórios batem com os lançamentos.
- Cada perfil só acessa o que tem permissão.
- Uma restauração de backup foi testada antes da entrada em produção.

### Fora da primeira versão

- Gateway de pagamento: pagamentos são apenas registrados.
- Nota fiscal: o comprovante é não fiscal.
- Integração com Booking e similares.
- Reserva online feita pelo próprio hóspede.
- Vários hotéis no mesmo sistema: cada instalação atende um hotel.
- Controle de estoque: extras como frigobar são lançamentos manuais na conta.
- Envio da FNRH ao sistema do governo.
- Autenticação em dois fatores e recuperação de senha por e-mail.

## 2. Arquitetura

Monólito modular: uma única aplicação com um banco de dados.

| Camada | Tecnologia |
|---|---|
| Aplicação | Next.js (App Router) com TypeScript |
| Interface | Tailwind CSS e componentes acessíveis Radix |
| Banco de dados | PostgreSQL |
| Acesso a dados | Drizzle ORM, com migrations versionadas |
| Validação | Zod |
| Login | Sessão própria gravada no banco, senha com Argon2 |
| PDF e QR Code | `@react-pdf/renderer` e `qrcode` |
| Testes | Vitest e Playwright |
| Infraestrutura | Docker Compose em VPS no Brasil, com Caddy para HTTPS |

### Módulos

| Módulo | Responsabilidade |
|---|---|
| `acesso` | Usuários, perfis, permissões, sessões e log de auditoria |
| `hotel` | Dados e configurações do estabelecimento |
| `hospedes` | Cadastro e histórico de hóspedes |
| `quartos` | Categorias, quartos e status |
| `tarifas` | Valor base por categoria, temporadas e cálculo das diárias |
| `reservas` | Reservas, alocações e disponibilidade |
| `hospedagens` | Check-in, check-out e hospedagem em andamento |
| `cobranca` | Conta, pagamentos, parcelas e comprovantes |
| `caixa` | Turnos de caixa e despesas |
| `relatorios` | Dashboard e relatórios, somente leitura |
| `qrcode` | Links seguros e geração dos QR Codes |

### Estrutura de pastas

```
src/
  app/            rotas, telas e ações de servidor
    (painel)/     telas da equipe, exigem login
    r/[token]/    página pública do hóspede
    q/[codigo]/   acesso da equipe pelo QR da porta
  modules/
    <modulo>/
      service.ts  interface pública do módulo
      schema.ts   tabelas do módulo
      rules.ts    regras puras, sem acesso ao banco
  lib/            utilitários, conexão e migrations (lib/db)
  ui/             componentes compartilhados
testes/
  unitarios/      regras sem banco
  integracao/     serviços com banco real
  navegador/      fluxos com Playwright
  apoio/          fábricas de dados e ajudantes
infra/            Docker, Compose e configuração do HTTPS
```

### Regras de isolamento

1. Cada módulo expõe um serviço. Os outros módulos só o chamam por ali e não acessam suas tabelas. A exceção é `relatorios`, que apenas lê.
2. As telas nunca falam direto com o banco. Passam pelo serviço, que valida os dados e checa a permissão. Uma futura API reaproveita os mesmos serviços.
3. As dependências não formam ciclos. Na notação abaixo, `A → B` significa que A usa B:
   - `hospedagens → cobranca → reservas → tarifas → quartos`
   - `hospedagens → reservas`, `hospedagens → quartos` e `reservas → quartos`
   - `reservas → hospedes` e `hospedagens → hospedes`
   - `cobranca → caixa` e `cobranca → qrcode`
   - `qrcode → reservas` e `qrcode → quartos`
   - `acesso` e `hotel` são usados por todos.

   O `caixa` não conhece pagamentos: a `cobranca` pede a ele que registre as entradas e saídas em dinheiro. A página pública do QR Code é montada na rota, chamando `qrcode` e `cobranca`.

## 3. Modelo de dados

Valores monetários são inteiros em centavos. Datas de estadia são `date`, e o fuso operacional é `America/Sao_Paulo`.

| Tabela | Conteúdo principal |
|---|---|
| `hotel` | Linha única: nome, documento, contato, horários, regras, Wi-Fi, prazo de guarda dos dados |
| `usuarios`, `perfis`, `perfil_permissoes`, `sessoes` | Acesso |
| `auditoria` | Autor, data, ação, entidade, valores antes e depois |
| `hospedes` | Nome, CPF ou passaporte, nascimento, nacionalidade, contato, endereço e demais campos da FNRH |
| `categorias` | Nome, capacidade, valor base da diária |
| `quartos` | Número, categoria, situação gravada (`livre`, `limpeza`), código do QR, ativo |
| `temporadas`, `temporada_valores` | Período e valor da diária por categoria |
| `alocacoes` | Quarto, período, tipo (`reserva`, `bloqueio`), ativa, motivo |
| `reservas` | Titular, quarto, datas, situação, observações |
| `reserva_noites` | Data e valor de cada noite |
| `hospedagens`, `hospedagem_acompanhantes` | Check-in, check-out, quem fez, acompanhantes |
| `conta_lancamentos` | Reserva, tipo (`extra`, `desconto`), descrição, valor, autor |
| `pagamentos` | Reserva, forma, valor, autorização, autor, turno, estorno de origem, chave de idempotência |
| `parcelas` | Pagamento, número, valor bruto e líquido, data prevista, situação, data de recebimento |
| `comprovantes` | Número sequencial, tipo, reserva, pagamento, data de emissão |
| `caixa_turnos` | Abertura, valor inicial, fechamento, valor esperado, contado e diferença |
| `caixa_movimentos` | Turno, tipo (`pagamento`, `estorno`, `despesa`, `sangria`, `reforco`), valor com sinal, motivo, autor |
| `despesas`, `despesa_categorias` | Descrição, categoria, valor, data, situação, forma, turno |
| `links_hospede` | Token, reserva, expiração, revogação |

## 4. Reservas e estadia

### Reservas

- Cada reserva ocupa um quarto específico, que pode ser trocado depois.
- Um grupo vira várias reservas com o mesmo titular.
- Situações: `pendente → confirmada → em_hospedagem → concluida`, com saídas para `cancelada` e `nao_compareceu`.
- Uma reserva `pendente` segura o quarto e não expira sozinha.
- `nao_compareceu` é marcado pela equipe, a partir da data de chegada.
- Na chegada sem reserva, o check-in cria a reserva e a hospedagem em uma única transação.

### Prevenção de venda dupla

Reservas e bloqueios de manutenção ficam em `alocacoes`, com a extensão `btree_gist` e esta restrição, criada em migration SQL:

```sql
EXCLUDE USING gist (quarto_id WITH =, periodo WITH &&) WHERE (ativa)
```

- `periodo` é um `daterange` que inclui a entrada e exclui a saída, então um hóspede pode sair e outro entrar no mesmo dia.
- Cancelar uma reserva ou marcar não comparecimento desativa a alocação.
- A violação da restrição vira um erro de conflito que informa a reserva ou o bloqueio envolvido.

### Status dos quartos

| Status na tela | Origem | Prioridade |
|---|---|---|
| Ocupado | Calculado: existe hospedagem ativa | 1 |
| Manutenção | Calculado: existe bloqueio ativo que inclui hoje | 2 |
| Limpeza | Gravado: o check-out define, a governança libera | 3 |
| Reservado | Calculado: chegada prevista para hoje, reserva `pendente` ou `confirmada` | 4 |
| Disponível | Nenhum dos anteriores | 5 |

Vale o status de menor número de prioridade. Um quarto em limpeza com chegada hoje mostra "Limpeza" e um indicador de chegada.

### Tarifas

- O valor da noite é o da temporada que inclui a data, se houver valor para a categoria. Caso contrário, é o valor base da categoria.
- Temporadas não podem se sobrepor.
- O valor de cada noite é gravado em `reserva_noites` na criação da reserva, então mudar preços depois não altera reservas existentes.
- Alterar datas calcula só as noites novas e remove as que saíram.
- Trocar de quarto mantém os valores gravados.
- Ajustes de valor de noite e descontos exigem permissão e ficam auditados.

### Check-in e check-out

- **Check-in:** exige que hoje esteja dentro do período da reserva, hóspede com documento e quarto liberado. Quem chega depois da data prevista mantém o quarto e as noites já reservadas. Para adiantar a entrada, primeiro alteram-se as datas. Entrar em quarto em limpeza exige `hospedagens.checkin_quarto_em_limpeza`. Os acompanhantes são registrados aqui.
- **Durante a estadia:** prorrogar, trocar de quarto ou encerrar antes passam pela mesma checagem de conflito.
- **Encerramento antecipado:** por padrão remove as noites não usadas. Mantê-las na conta é um ajuste que exige permissão.
- **Check-out:** exige saldo zero. Sair com saldo pendente exige `hospedagens.checkout_com_saldo`, e o valor continua a receber. Ao concluir, o quarto vai para `limpeza`.
- **Saída atrasada:** o sistema não encerra hospedagens sozinho. Hospedagens que passaram da data de saída aparecem em destaque no dashboard.

## 5. Financeiro

### Conta

- Cada reserva tem uma conta desde a criação, então um sinal pode ser recebido antes do check-in.
- `total = noites + extras − descontos`
- `saldo = total − pagamentos líquidos de estornos`
- Saldo negativo significa valor a devolver ao hóspede.

### Pagamentos

- Uma conta aceita vários pagamentos e formas diferentes: `dinheiro`, `pix`, `cartao_debito`, `cartao_credito`.
- Um pagamento não pode ser maior que o saldo. O troco em dinheiro é só um cálculo da tela, e registra-se o valor aplicado à conta.
- Pagamento nunca é editado nem apagado. A correção é um estorno com motivo, que exige permissão e gera um lançamento inverso.
- O estorno pode ser parcial, exceto em crédito parcelado, onde é sempre total.
- Uma chave de idempotência enviada pelo formulário impede lançamentos duplicados por duplo clique.
- No cancelamento, a multa entra como extra e a devolução como estorno, ambas decididas pela equipe. Não há política de cancelamento automática.

### Parcelas no cartão

- O crédito quita a conta do hóspede na hora. As parcelas controlam o que a operadora ainda vai repassar ao hotel.
- São informados o número de parcelas e, opcionalmente, a taxa percentual da maquininha.
- O sistema gera valor bruto, valor líquido e data prevista de cada parcela, a cada 30 dias a partir do pagamento.
- A diferença de centavos fica na primeira parcela.
- O financeiro dá baixa nas parcelas recebidas, uma a uma ou em lote.
- O estorno cancela as parcelas pendentes. As já recebidas continuam no histórico, e a devolução à operadora é lançada como despesa.

### Caixa

- Há um turno aberto por vez no hotel, com valor inicial informado.
- Tudo que altera o dinheiro físico vira um registro em `caixa_movimentos`: pagamentos e estornos em dinheiro, despesas pagas do caixa, sangrias e reforços.
- `saldo esperado = valor inicial + soma dos movimentos do turno`
- Pagamentos e estornos em dinheiro exigem turno aberto. PIX e cartão ficam vinculados ao turno, se houver, só para conferência, e não geram movimento.
- Sangrias e reforços exigem motivo.
- No fechamento, informa-se o valor contado, e o sistema grava esperado, contado e diferença.
- Fecha o turno quem o abriu ou quem tem `caixa.fechar_qualquer`.
- Turno fechado não pode ser alterado. Um novo turno pode ser aberto em seguida.

### Despesas

- Campos: categoria, descrição, valor, data e situação (`a_pagar`, `paga`).
- Uma despesa paga em dinheiro do caixa exige turno aberto e vira saída desse turno.

### Comprovantes

- São PDFs com número sequencial, dados do hotel e do hóspede, itens, pagamentos, QR Code do hóspede e o aviso "Documento sem valor fiscal".
- Tipos: `pagamento` e `extrato_fechamento`.
- A numeração vem de um contador atualizado na mesma transação, para não deixar buracos.
- A segunda via usa os dados gravados e é marcada como "2ª via".

### Consistência

O pagamento, os lançamentos, as parcelas e o vínculo com o caixa são gravados em uma única transação do banco.

## 6. Permissões e segurança

### Permissões

- São códigos por ação, como `reservas.criar` e `pagamentos.estornar`, definidos no código e agrupados em perfis editáveis pela tela de administração.
- Cada método de serviço verifica a permissão no servidor. Esconder um botão na tela é só conveniência.
- O perfil Administrador sempre tem acesso total e não pode ser editado.
- O sistema impede desativar ou rebaixar o último administrador ativo.

| Perfil inicial | Acesso |
|---|---|
| Administrador | Tudo, incluindo usuários, perfis e configurações |
| Gerente | Toda a operação, relatórios, descontos, estornos e auditoria |
| Recepção | Hóspedes, reservas, check-in/check-out, pagamentos e operação do caixa |
| Governança | Consulta de quartos e alteração de limpeza e manutenção |
| Financeiro | Pagamentos, parcelas, despesas, caixa e relatórios financeiros |

### Contas e sessões

- Usuários são desativados, nunca apagados.
- Senha com no mínimo 10 caracteres, armazenada com Argon2.
- O cookie de sessão é `HttpOnly`, `Secure` e `SameSite=Lax`.
- A sessão expira após 12 horas sem uso e é encerrada ao trocar a senha ou desativar a conta.
- Após 5 tentativas de login erradas, o acesso fica bloqueado por 15 minutos.
- O administrador gera uma senha temporária, que precisa ser trocada no próximo acesso. O primeiro administrador é criado por um comando de instalação.

### Auditoria

São registrados: estornos, descontos e ajustes de valor, fechamentos de caixa, mudanças de usuários e permissões, consulta de documento completo, anonimização e revogação de links. A aplicação não oferece alteração nem exclusão desses registros.

### QR Code

- **Hóspede, `/r/<token>`:** impresso no comprovante, abre sem login, com token aleatório de 256 bits.
  - Mostra dados do hotel, regras, horários, primeiro nome, datas, quarto, itens e saldo.
  - Nunca mostra CPF, telefone ou endereço.
  - A senha do Wi-Fi só aparece durante a estadia.
  - O link é criado junto com a reserva, pode ser revogado e expira 30 dias após o check-out, o cancelamento ou o não comparecimento.
  - A página tem `noindex` e limite de requisições.
- **Equipe, `/q/<código>`:** impresso na porta do quarto, usa um código aleatório do quarto e abre a ficha dele. Sem login, leva à tela de entrada e não revela nada.
- O sistema gera uma folha imprimível com os QR Codes de todos os quartos.

### LGPD

- O sistema coleta só o necessário e não guarda foto de documento.
- CPF e documento aparecem mascarados nas listas. Ver o número completo exige `hospedes.ver_documento` e fica auditado.
- O hotel pode exportar os dados de um hóspede e anonimizá-lo a pedido, sem afetar os totais financeiros. Hóspedes com hospedagem ativa ou saldo em aberto não podem ser anonimizados.
- O prazo de guarda fica em `hotel`, com valor inicial de 5 anos. Passado o prazo, o sistema lista os cadastros elegíveis, e a anonimização é confirmada por uma pessoa.

## 7. Telas

- **Dashboard:** chegadas e saídas do dia, saídas atrasadas, ocupação, quartos por status, limpezas pendentes, receita do dia e do mês, saldos em aberto e parcelas previstas.
- **Mapa de reservas:** grade de quartos por dias, para ver a ocupação e criar reservas. É a tela central da recepção.
- **Quartos:** cartões por status. A governança usa no celular, com botões grandes.
- **Hóspedes, reservas e hospedagens:** busca, ficha completa e as ações de check-in e check-out.
- **Financeiro:** contas, parcelas, despesas e caixa.
- **Relatórios:** reservas, ocupação e diária média, movimentações financeiras por forma e categoria, parcelas a receber e turnos de caixa. Todos têm filtro por período, exportação em CSV e versão para impressão.
- **Administração:** usuários, perfis, categorias, quartos, tarifas, dados do hotel e auditoria.

A interface é em português, com R$, datas em dd/mm/aaaa e fuso de Brasília, e funciona a partir de 360 px de largura. O mapa de reservas tem rolagem horizontal própria no celular.

## 8. Erros

- Erros de regra de negócio são tipados no serviço e viram mensagens claras, como "Quarto 12 já reservado de 10/11 a 12/11", com link para a reserva em conflito.
- Erros de validação aparecem no próprio campo.
- Falta de permissão mostra uma mensagem de acesso negado, e sessão expirada leva ao login.
- Erros inesperados mostram uma mensagem genérica com um código de ocorrência. O detalhe vai para o log estruturado, sem dados pessoais.

## 9. Testes

- **Regras puras (Vitest):** cálculo de diárias, parcelas, saldo, saldo esperado do caixa e prioridade de status.
- **Integração com PostgreSQL real em Docker:** reservas simultâneas, restrição de exclusão, transações, idempotência e permissões de cada serviço.
- **Ponta a ponta (Playwright):** reserva → check-in → pagamento → check-out → comprovante, fechamento de caixa, restrições por perfil, página pública do QR e uso em largura de celular.
- **CI:** GitHub Actions roda lint, checagem de tipos e todos os testes a cada alteração.

## 10. Implantação

- VPS no Brasil com Docker Compose: aplicação, PostgreSQL e Caddy, com HTTPS automático.
- Migrations rodam no deploy, e um comando de instalação cria os perfis iniciais e o primeiro administrador.
- Backup diário com `pg_dump`, criptografado, enviado para fora do servidor e guardado por 30 dias.
- Segredos ficam em variáveis de ambiente, fora do repositório.
- O procedimento de restauração é documentado e testado antes da entrada em produção.
- O cliente fornece o domínio e contrata a VPS e o armazenamento dos backups.

## 11. Fases de entrega

| Fase | Entrega |
|---|---|
| 1. Fundação | Projeto, banco, login, perfis, auditoria, layout e deploy inicial |
| 2. Cadastros | Hóspedes, categorias, quartos, tarifas e temporadas |
| 3. Operação | Reservas, mapa, check-in/check-out e status dos quartos |
| 4. Financeiro | Conta, pagamentos, parcelas, comprovantes, caixa e despesas |
| 5. Visão geral | Dashboard, relatórios, QR Codes e ferramentas de LGPD |
| 6. Implantação | Homologação com o cliente, manual curto e entrada em produção |

## 12. Pontos a confirmar com o cliente

O desenvolvimento segue com o comportamento indicado até que o cliente decida diferente.

| Ponto | Comportamento adotado |
|---|---|
| Emissão de NFS-e | Fora do sistema, comprovante sem valor fiscal |
| Como a FNRH é enviada hoje | Sistema só guarda os campos da ficha |
| Prazo de guarda dos dados | 5 anos, configurável |
| Número de recepções e caixas físicos | Um caixa, um turno aberto por vez |
| Prazo de repasse da operadora de cartão | A cada 30 dias |
