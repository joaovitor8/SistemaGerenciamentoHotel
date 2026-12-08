# Troca do PostgreSQL por arquivos JSON — design

Data: 2026-12-08

## Intenção

Tirar o PostgreSQL (hoje no Docker) e guardar os dados em arquivos `.json`, um por tabela. É uma etapa: o
destino depois é um banco NoSQL, ainda não escolhido. Por isso o JSON deve ter o formato de "coleções de
documentos", para que a troca futura seja reimplementar uma camada pequena, sem mexer de novo nos módulos.

O usuário quer ir com calma: primeiro só JSON, bem feito, com os testes passando.

## Objetivos

- Nenhuma dependência de PostgreSQL, Drizzle ou `postgres` no código, nos testes, no CI e na infra.
- Dados em `dados/<tabela>.json` (pasta configurável), um arquivo por tabela, cada um com um array de registros.
- O sistema se comporta exatamente como hoje: mesmas telas, mesmas regras, mesmas mensagens de erro.
- As garantias que o banco dava continuam valendo: transação tudo-ou-nada, unicidade, "sem sobreposição",
  sem duas gravações simultâneas conflitando, arquivo nunca corrompido por gravação pela metade.
- Os testes de integração atuais continuam testando o mesmo comportamento, agora contra arquivos.

## Fora do escopo

- Escolher ou integrar o banco NoSQL.
- Migrar os dados que hoje estão no Postgres de desenvolvimento (projeto pessoal, sem cliente real: os dados
  se recriam com `npm run instalar` e `npm run seed:homologacao`). *Decisão do Claude — corrigir se precisar.*
- Rodar mais de um servidor do app ao mesmo tempo sobre a mesma pasta (o desenho suporta vários processos,
  mas não foi pensado para escala).
- Mudanças de tela ou de regra de negócio.

## Anti-objetivos (falharia mesmo "funcionando")

- Um arquivo `.json` truncado ou meio escrito depois de um erro ou de um desligamento.
- Duas reservas para o mesmo quarto no mesmo período, ou dois turnos de caixa abertos, por corrida entre
  requisições.
- Uma camada genérica grande, tipo "ORM caseiro", com linguagem de consulta própria. A camada deve ser
  pequena; filtros e ordenações ficam em TypeScript comum (`filter`, `sort`) nos módulos.

## Abordagens consideradas

- **A) Um arquivo por tabela + camada de coleções (escolhida pelo usuário).** Legível, cada arquivo vira uma
  coleção NoSQL depois. Risco: desligamento exato entre a troca de dois arquivos de uma mesma transação deixa
  um atualizado e outro não (mitigado abaixo).
- **B) Um arquivo único `banco.json`.** Transação perfeita e código um pouco menor, mas arquivo grande e menos
  legível. Não escolhida.
- **C) Motor SQL em memória (alasql) salvo em JSON.** Menos reescrita, mas não tem `unaccent`, restrições de
  exclusão nem várias funções do Postgres, e não aproxima do NoSQL. Descartada.

## Desenho

### Camada de dados — `src/lib/db/`

Substitui o Drizzle. Exporta o mesmo nome `db` e os mesmos tipos `Database`, `Transacao` e `Db`, para que as
assinaturas dos serviços (`fn(db: Db, ...)`) e as páginas que passam `db` continuem iguais.

- **Coleções.** Cada tabela é declarada uma vez, com seu tipo TypeScript:
  `colecao<Reserva>("reservas", { datas: ["criadaEm", "encerradaEm"], unicos: [["alocacaoId"]] })`.
  - `datas`: campos `timestamp` que viram `Date` ao ler do JSON (no arquivo ficam como texto ISO).
    Campos `date` do Postgres já são strings `AAAA-MM-DD` hoje e continuam strings.
  - `unicos`: grupos de campos que não podem repetir. Aceita condição, para os índices únicos parciais
    (ex.: `cpf` só quando não é nulo; um link ativo por reserva só quando `revogadoEm` é nulo).
- **Operações da coleção** (pequenas e no formato de um banco de documentos):
  `listar()`, `buscar(id)`, `inserir(doc)`, `atualizar(id, mudancas)`, `remover(id)`, e variantes por filtro
  (`removerOnde(fn)`, `atualizarOnde(fn, mudancas)`). `inserir` preenche `id` (UUID) e os padrões declarados
  (`criadoEm = agora`, `ativo = true`, etc.) — hoje esses padrões vêm do `defaultRandom()`/`default()` do schema.
  Tabelas com chave composta (`perfil_permissoes`, `reserva_noites`, `temporada_valores`) não ganham `id`.
- **Transação.** `db.transacao(async (tx) => ...)`. Todas as transações do processo passam por uma fila única
  (uma de cada vez). Isso substitui os 7 `FOR UPDATE` e torna seguras as verificações "ler e depois gravar".
  Dentro da transação, a coleção é copiada na primeira escrita; se a função lançar erro, as cópias são
  descartadas e nada é gravado. Se der certo, grava os arquivos que mudaram.
- **Transação dentro de transação** (hoje são 10 usos de `tx.transaction`, como ponto de salvamento): roda na
  mesma transação, mas se a função interna lançar erro, só as mudanças dela são desfeitas e o erro sobe para
  quem chamou decidir — o mesmo comportamento do savepoint do Postgres.
- **Escrita fora de transação** (hoje 8 `db.insert/update/delete` soltos) vira uma transação de uma operação só.
- **Leituras fora de transação** leem o estado já confirmado, sem entrar na fila.
- **Gravação segura.** Cada arquivo é escrito em `<tabela>.json.tmp` e depois renomeado por cima do original
  (a troca é atômica no mesmo disco). Numa transação com vários arquivos, todos os `.tmp` são escritos
  primeiro e só depois renomeados, deixando a janela de inconsistência no mínimo possível.
- **Vários processos.** Além do app, gravam na pasta: `instalar`, `seed:homologacao`, `demo:resetar`
  (em produção roda num contêiner separado) e o backup lê. Por isso:
  - uma trava entre processos: arquivo `dados/.trava` criado em modo exclusivo (`wx`) e mantido **durante a
    transação inteira** (não só no commit), para que um processo nunca grave por cima do que outro acabou de
    gravar; quem encontra a trava espera e tenta de novo; trava mais velha que 30 s é considerada abandonada;
  - um arquivo `dados/.versao` é atualizado a cada commit; ao pegar a trava, e antes de cada leitura fora de
    transação, o processo confere a versão e, se mudou, recarrega os arquivos do disco.
- **Pasta.** `DADOS_DIR` (padrão `./dados`). Nos testes, uma pasta temporária própria. `dados/` entra no
  `.gitignore`. Arquivo inexistente = coleção vazia.

### Regras que o Postgres garantia e passam para o código

| Hoje no banco | Passa a ser |
|---|---|
| `unique` / índice único (erro `23505`) | `unicos` da coleção lança `ErroUnico`; as funções `ehViolacaoUnica` dos módulos passam a checar `ErroUnico` |
| `EXCLUDE ... sem sobreposição` em `alocacoes` e `temporadas` (erro `23P01`) | A verificação explícita que já existe (`garantirLivre` em `reservas/alocacoes.ts`, e a equivalente em `tarifas/service.ts`) passa a ser a única proteção: como as transações são em fila, não há mais corrida, e o tratamento de `23P01` sai |
| `check` (saída > entrada, fim ≥ início, hotel linha única) | Verificação explícita onde se grava |
| `on delete cascade` | O serviço que apaga remove também os filhos (`perfil_permissoes`, `sessoes`, `reserva_noites`, `hospedagem_acompanhantes`, `temporada_valores`) |
| Joins, `count`, `sum`, agrupamentos, paginação | `filter`/`map`/`reduce`/`sort`/`slice` em TypeScript nos módulos |
| `unaccent` + `ilike` na busca | função `normalizarBusca(texto)` (minúsculas + remover acentos com `normalize("NFD")`) |
| `contadores` (número do comprovante) | mesma tabela, incrementada dentro da transação |

### Schemas e tipos

Os `schema.ts` de cada módulo deixam de usar `pgTable`. Passam a ter os tipos (`Reserva`, `Quarto`, ...) e a
declaração da coleção. Os 12 usos de `$inferSelect`/`$inferInsert` passam a usar esses tipos.

### O que sai

- Dependências `drizzle-orm`, `drizzle-kit`, `postgres`.
- `src/lib/db/migrations/`, `drizzle.config.ts`, `migrar.ts`, `migrar-cli.ts`, script `db:gerar`/`db:migrar`
  e o passo de migrations do `infra/deploy.sh` e do `build:scripts`.
- O Postgres de `infra/docker-compose.dev.yml` (o arquivo deixa de existir) e de `docker-compose.prod.yml`.
- O serviço `postgres` do CI e as variáveis `DATABASE_URL`/`DATABASE_URL_TESTE` (`.env.example` ganha `DADOS_DIR`).

### O que muda fora dos módulos

- **`/api/saude`**: responde 200 se a pasta de dados existe e dá para ler e escrever nela; 503 se não.
- **Seed e demo** (`dados-homologacao.ts`, `seed-homologacao.ts`, `resetar-demo.ts`, `conferir-totais.ts`):
  reescritos sobre as coleções. `resetarDemo` mantém as duas travas de segurança (DEMO=1 e a marca dos dados
  de demonstração) e esvazia todas as coleções menos `perfis`, `perfil_permissoes`, `usuarios` e `hotel`.
- **Produção** (`docker-compose.prod.yml`): um volume `dados_hotel` montado em `/app/dados` no `app`, no `demo`
  e no `backup`. O Dockerfile cria a pasta com dono `node`.
- **Backup** (`infra/backup/*.sh`): em vez de `pg_dump`, pega a trava `.trava` (criação exclusiva com
  `set -o noclobber`), copia a pasta para um `.tar.gz`, solta a trava, e segue igual (criptografa e envia).
  `restaurar.sh` extrai o `.tar.gz` de volta com o app parado. Os testes de backup/restauração acompanham.
- **Docs**: `README.md`, `docs/operacao/deploy.md`, `restauracao.md` e `homologacao.md` atualizados.

### Testes

- `testes/apoio/db.ts`: `limparBanco()` apaga os arquivos da pasta de teste e zera o estado em memória.
- `global-setup.ts`: cria a pasta temporária e define `DADOS_DIR`; não há mais migrations.
- `fabricas.ts` e os testes que consultam o banco direto passam a usar as coleções. **As asserções de
  comportamento não mudam** — elas são a rede de segurança da troca.
- `testes/integracao/db/db.test.ts` passa a testar a camada nova: tudo-ou-nada, unicidade (inclusive parcial),
  datas voltando como `Date`, gravação atômica, recarga quando outro processo grava.
- Novo teste: duas transações concorrentes tentando alocar o mesmo quarto — só uma consegue.
- E2E (`testes/navegador/preparar.ts`, `playwright.config.ts`) usam uma pasta de dados própria.

## Ordem de trabalho (com calma)

Os módulos se cruzam, então não dá para ter metade em Postgres e metade em JSON rodando junto. A troca é feita
numa só leva, mas em passos verificáveis:

1. Camada de coleções + seus testes (sem mexer nos módulos).
2. Tipos e declarações de coleção em todos os `schema.ts`.
3. Módulos, um por vez, do mais simples ao mais acoplado: hotel, quartos, tarifas, hospedes, acesso, qrcode,
   caixa, reservas, hospedagens, cobranca, relatorios, lgpd — cada um com seus testes de integração adaptados.
4. Seed, demo, saúde, scripts.
5. Remoção do Drizzle/Postgres, infra, CI e docs.
6. `typecheck`, `lint`, `test:unit`, `test:int` e `test:e2e` passando.

O usuário faz os commits; ao fim de cada passo o Claude avisa que é um bom ponto para commitar.

## Deixado para quem constrói

- Nomes exatos das funções da camada e de `ErroUnico`, desde que no formato descrito.
- Formato do JSON gravado: indentado com 2 espaços (legível); trocar para compacto só se ficar lento.
- Tempo de espera e número de tentativas da trava entre processos.
