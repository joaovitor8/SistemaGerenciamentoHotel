# Fase 1: Fundação. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** aplicação rodando com banco, login, perfis, auditoria, dados do hotel, layout responsivo, CI e imagem de produção.

**Architecture:** monólito Next.js com módulos `acesso` e `hotel`, sessão própria gravada no PostgreSQL e bibliotecas compartilhadas em `src/lib`.

**Tech Stack:** Next.js (App Router), TypeScript, Tailwind, Radix, PostgreSQL 17, Drizzle, Zod, `@node-rs/argon2`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-04-sistema-gerenciamento-hotel-design.md`

## Global Constraints

Valem as de `2026-11-04-hotel-00-convencoes.md`, que também define as interfaces e o catálogo de permissões.

- Senha com no mínimo 10 caracteres.
- Sessão expira após 12 horas sem uso.
- Após 5 tentativas de login erradas, o acesso fica bloqueado por 15 minutos.

## Review Focus

- E-mail digitado com maiúsculas ou espaços no login: deve encontrar a mesma conta. (Tarefa 4)
- E-mail inexistente no login: mesma mensagem de senha errada, sem revelar se a conta existe. (Tarefa 4)
- Usuário desativado com sessão aberta: a próxima requisição já volta ao login. (Tarefa 5)
- Perfil editado com usuário logado: a permissão vale na requisição seguinte, sem novo login. (Tarefa 5)
- Usuário com senha temporária tentando abrir outra página: é levado à troca de senha. (Tarefa 7)

---

### Tarefa 1: Projeto, banco e testes

**Files:**
- Create: `package.json`, `next.config.ts`, `tsconfig.json`, `docker-compose.dev.yml`, `.env.example`, `.gitignore`, `drizzle.config.ts`, `vitest.config.ts`, `src/db/index.ts`, `src/db/migrar.ts`, `src/test/global-setup.ts`, `src/test/db.ts`
- Test: `src/db/db.int.test.ts`

**Interfaces:**
- Produces: `db`, `Db`, `limparBanco(): Promise<void>` e os comandos da tabela de convenções.

- [ ] **Passo 1: Gerar o esqueleto.** Rodar `npx create-next-app@latest hotel-app --ts --tailwind --eslint --app --src-dir --import-alias "@/*"` no scratchpad, porque o nome da pasta do repositório tem maiúsculas e a pasta já contém arquivos. Copiar o conteúdo para a raiz, sem sobrescrever `README.md` e `LICENSE`. Usar `sistema-gerenciamento-hotel` como `name`. Definir `output: 'standalone'` em `next.config.ts`.
- [ ] **Passo 2: Criar `docker-compose.dev.yml`.** Dois serviços `postgres:17`: `db` na porta 5432 com volume, banco `hotel`; `db_teste` na porta 5433 com `tmpfs`, banco `hotel_teste`. `.env.example` traz `DATABASE_URL` e `DATABASE_URL_TESTE`.
- [ ] **Passo 3: Configurar Vitest.** Dois projetos: `unit` (`src/**/*.test.ts`, excluindo `*.int.test.ts`) e `int` (`src/**/*.int.test.ts`, com `fileParallelism: false`, `globalSetup` que aplica as migrations em `DATABASE_URL_TESTE`).
- [ ] **Passo 4: Escrever o teste que falha.**

```ts
it('conecta e executa uma consulta', async () => {
  const r = await db.execute(sql`select 1 as ok`);
  expect(r[0].ok).toBe(1);
});
```

- [ ] **Passo 5: Rodar e ver falhar.** `npm run test:int`. Esperado: FAIL, módulo `@/db` inexistente.
- [ ] **Passo 6: Implementar `src/db/index.ts`** com driver `postgres` e `drizzle`, lendo `DATABASE_URL_TESTE` quando `NODE_ENV === 'test'`. `limparBanco()` faz `TRUNCATE ... CASCADE` em todas as tabelas do schema `public`, exceto `__drizzle_migrations`.
- [ ] **Passo 7: Rodar e ver passar.** `npm run test:int`, `npm run lint`, `npm run typecheck`. Esperado: PASS.
- [ ] **Passo 8: Avisar o usuário** (sugestão: `chore: cria projeto Next.js com banco e testes`).

### Tarefa 2: Bibliotecas de datas, dinheiro, erros e ações

**Files:**
- Create: `src/lib/datas.ts`, `src/lib/dinheiro.ts`, `src/lib/erros.ts`, `src/lib/acao.ts`, `src/lib/log.ts`
- Test: `src/lib/datas.test.ts`, `src/lib/dinheiro.test.ts`, `src/lib/acao.test.ts`

**Interfaces:**
- Produces: as de `erros.ts` e `acao.ts` nas convenções, mais:
  - `hojeBrasil(agora?: Date): DataISO`
  - `adicionarDias(d: DataISO, n: number): DataISO`
  - `noitesEntre(entrada: DataISO, saida: DataISO): DataISO[]`
  - `formatarData(d: DataISO): string`
  - `parseBRL(texto: string): number`
  - `formatarBRL(centavos: number): string`
  - `registrarErro(ocorrencia: string, erro: unknown): void`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
expect(hojeBrasil(new Date('2026-11-05T02:30:00Z'))).toBe('2026-11-04'); // 23:30 em Brasília
expect(noitesEntre('2026-11-10', '2026-11-12')).toEqual(['2026-11-10', '2026-11-11']);
expect(adicionarDias('2026-12-31', 1)).toBe('2027-01-01');
expect(formatarData('2026-11-04')).toBe('04/11/2026');

expect(parseBRL('R$ 1.234,56')).toBe(123456);
expect(parseBRL('10')).toBe(1000);
expect(parseBRL('0,07')).toBe(7);
expect(() => parseBRL('abc')).toThrow(ErroValidacao);
expect(formatarBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');

// executarAcao
expect(await executarAcao(async () => 1)).toEqual({ ok: true, dados: 1 });
const r = await executarAcao(async () => { throw new ErroNegocio('X', 'msg', '/a'); });
expect(r).toMatchObject({ ok: false, tipo: 'negocio', mensagem: 'msg', link: '/a' });
const i = await executarAcao(async () => { throw new Error('segredo'); });
expect(i).toMatchObject({ ok: false, tipo: 'inesperado' });
expect(i.ok === false && i.mensagem).not.toContain('segredo');
expect(i.ok === false && i.ocorrencia).toMatch(/^[A-Z0-9]{8}$/);
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:unit`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Datas calculadas com aritmética UTC sobre o texto, nunca com o fuso local. `hojeBrasil` usa `Intl.DateTimeFormat` com `America/Sao_Paulo`. `registrarErro` escreve JSON em `console.error`, sem dados de entrada.
- [ ] **Passo 4: Rodar e ver passar.** `npm run test:unit`. Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat: adiciona utilitários de data, dinheiro e erros`).

### Tarefa 3: Permissões, perfis, auditoria e instalação

**Files:**
- Create: `src/modules/acesso/schema.ts`, `src/modules/acesso/permissoes.ts`, `src/modules/acesso/service.ts`, `src/scripts/instalar.ts`, `src/test/fabricas.ts`
- Test: `src/modules/acesso/permissoes.test.ts`, `src/modules/acesso/instalar.int.test.ts`

**Interfaces:**
- Produces:
  - `exigirPermissao`, `registrarAuditoria`, `Ator`, `Permissao` (ver convenções)
  - `PERMISSOES: readonly Permissao[]`
  - `PERFIS_INICIAIS: Record<string, { acessoTotal: boolean; permissoes: Permissao[] }>`
  - `instalar(admin: { nome: string; email: string; senha: string }): Promise<void>`
  - `atorCom(...p: Permissao[]): Ator`
  - `novoUsuario(perfil?: string): Promise<{ id: string; email: string; senha: string }>`
- Tabelas: `usuarios` (`nome`, `email` único em minúsculas, `senha_hash`, `perfil_id`, `ativo`, `trocar_senha`, `tentativas_falhas`, `bloqueado_ate`), `perfis` (`nome` único, `sistema`, `acesso_total`), `perfil_permissoes`, `sessoes` (`token_hash` único, `usuario_id`, `ultimo_uso`), `auditoria` (`usuario_id`, `acao`, `entidade`, `entidade_id`, `antes jsonb`, `depois jsonb`, `criado_em`).

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(PERFIS_INICIAIS['Administrador'].acessoTotal).toBe(true);
for (const p of Object.values(PERFIS_INICIAIS))
  for (const c of p.permissoes) expect(PERMISSOES).toContain(c);
expect(PERFIS_INICIAIS['Gerente'].permissoes).not.toContain('usuarios.gerenciar');
expect(PERFIS_INICIAIS['Governança'].permissoes).toEqual(
  expect.arrayContaining(['quartos.ver', 'quartos.alterar_limpeza', 'quartos.bloquear']));
expect(() => exigirPermissao(atorCom(), 'reservas.criar')).toThrow(ErroPermissao);

// integração
await instalar({ nome: 'A', email: 'a@x.com', senha: 'senhasegura1' });
await instalar({ nome: 'A', email: 'a@x.com', senha: 'senhasegura1' }); // repetir não duplica nem altera a senha
expect(await contarPerfis()).toBe(5);
expect(await contarUsuarios()).toBe(1);
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:unit` e `npm run test:int`. Esperado: FAIL.
- [ ] **Passo 3: Implementar** o catálogo e os perfis exatamente como a tabela das convenções, os schemas, gerar a migration com `npm run db:gerar`, e `instalar` idempotente. `src/scripts/instalar.ts` lê `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` do ambiente (`npm run instalar`).
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(acesso): adiciona permissões, perfis e auditoria`).

### Tarefa 4: Login e sessões

**Files:**
- Create: `src/modules/acesso/senha.ts`, `src/modules/acesso/sessao-next.ts`
- Modify: `src/modules/acesso/service.ts`
- Test: `src/modules/acesso/sessao.int.test.ts`

**Interfaces:**
- Consumes: tabelas da Tarefa 3.
- Produces:
  - `autenticar(email: string, senha: string, agora?: Date): Promise<{ token: string; trocarSenha: boolean }>`
  - `atorDaSessao(token: string, agora?: Date): Promise<(Ator & { trocarSenha: boolean }) | null>`
  - `encerrarSessao(token: string): Promise<void>`
  - `trocarSenha(ator: Ator, atual: string, nova: string): Promise<void>`
  - `obterAtor()`, `obterAtorOpcional()`, `definirCookieSessao(token: string)`, `limparCookieSessao()`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const u = await novoUsuario();
const { token } = await autenticar(`  ${u.email.toUpperCase()} `, u.senha);
expect((await atorDaSessao(token))?.usuarioId).toBe(u.id);

// mesma mensagem para senha errada e conta inexistente
const e1 = await autenticar(u.email, 'errada').catch((e) => e);
const e2 = await autenticar('naoexiste@x.com', 'errada').catch((e) => e);
expect(e1).toBeInstanceOf(ErroNegocio);
expect(e1.message).toBe(e2.message);

// bloqueio: 5 erros bloqueiam 15 minutos, inclusive a senha certa
const t0 = new Date('2026-11-04T12:00:00Z');
for (let i = 0; i < 5; i++) await autenticar(u.email, 'errada', t0).catch(() => {});
await expect(autenticar(u.email, u.senha, t0)).rejects.toMatchObject({ codigo: 'LOGIN_BLOQUEADO' });
await expect(autenticar(u.email, u.senha, new Date(t0.getTime() + 15 * 60_000 + 1))).resolves.toBeDefined();

// 12h de inatividade
expect(await atorDaSessao(token, new Date(Date.now() + 12 * 3600_000 + 1000))).toBeNull();

// trocar a senha encerra as outras sessões, senha curta é recusada
const ator = (await atorDaSessao(token))!;
await expect(trocarSenha(ator, u.senha, 'curta')).rejects.toBeInstanceOf(ErroValidacao);
await trocarSenha(ator, u.senha, 'novasenhasegura');
expect(await atorDaSessao(token)).toBeNull();
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:int`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** Token de 32 bytes aleatórios, gravado como SHA-256. Conta inexistente também executa um Argon2, para não revelar a existência pelo tempo. O cookie é `HttpOnly`, `SameSite=Lax` e `Secure` quando `NODE_ENV === 'production'`. As permissões são lidas a cada `atorDaSessao`, e o perfil com `acesso_total` recebe o catálogo inteiro.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(acesso): adiciona login e sessões`).

### Tarefa 5: Gestão de usuários e perfis

**Files:**
- Modify: `src/modules/acesso/service.ts`
- Test: `src/modules/acesso/gestao.int.test.ts`

**Interfaces:**
- Produces:
  - `criarUsuario(ator, { nome, email, perfilId }): Promise<{ id: string; senhaTemporaria: string }>`
  - `atualizarUsuario(ator, { id, nome?, perfilId? })`
  - `desativarUsuario(ator, id)`, `reativarUsuario(ator, id)`
  - `gerarSenhaTemporaria(ator, id): Promise<string>`
  - `listarUsuarios(ator)`, `listarPerfis(ator)`
  - `salvarPerfil(ator, { id?, nome, permissoes: Permissao[] })`, `excluirPerfil(ator, id)`
  - `listarAuditoria(ator, filtros: { entidade?, usuarioId?, de?, ate?, pagina })`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
const adm = atorCom('usuarios.gerenciar', 'perfis.gerenciar');
// último administrador protegido
const unico = await novoUsuario('Administrador');
await expect(desativarUsuario(adm, unico.id)).rejects.toMatchObject({ codigo: 'ULTIMO_ADMIN' });
await expect(atualizarUsuario(adm, { id: unico.id, perfilId: recepcaoId })).rejects.toMatchObject({ codigo: 'ULTIMO_ADMIN' });
// perfil Administrador não é editável; perfil em uso não é excluído
await expect(salvarPerfil(adm, { id: adminPerfilId, nome: 'X', permissoes: [] })).rejects.toMatchObject({ codigo: 'PERFIL_SISTEMA' });
await expect(excluirPerfil(adm, perfilEmUsoId)).rejects.toMatchObject({ codigo: 'PERFIL_EM_USO' });
// desativar encerra a sessão
const { token } = await autenticar(outro.email, outro.senha);
await desativarUsuario(adm, outro.id);
expect(await atorDaSessao(token)).toBeNull();
// mudança de perfil vale na requisição seguinte
await salvarPerfil(adm, { id: perfilDoFulano, nome: 'Recepção', permissoes: ['quartos.ver'] });
expect((await atorDaSessao(tokenFulano))?.permissoes.has('reservas.criar')).toBe(false);
// senha temporária força a troca
const senha = await gerarSenhaTemporaria(adm, outro.id);
expect((await autenticar(outro.email, senha)).trocarSenha).toBe(true);
// tudo auditado
expect(await ultimaAuditoria()).toMatchObject({ acao: 'usuario.senha_temporaria', entidadeId: outro.id });
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, registrando auditoria em toda alteração de usuário e perfil, sem gravar hash de senha em `antes` e `depois`. `gerarSenhaTemporaria` encerra as sessões da conta.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(acesso): adiciona gestão de usuários e perfis`).

### Tarefa 6: Dados do hotel

**Files:**
- Create: `src/modules/hotel/schema.ts`, `src/modules/hotel/service.ts`
- Test: `src/modules/hotel/service.int.test.ts`

**Interfaces:**
- Produces:
  - `obterHotel(tx?: Db): Promise<Hotel>`
  - `salvarHotel(ator, dados)`
  - `Hotel = { nome, documento, telefone, email, endereco, horarioCheckin, horarioCheckout, regras, wifiRede, wifiSenha, prazoGuardaAnos }`

- [ ] **Passo 1: Escrever o teste que falha.**

```ts
expect((await obterHotel()).prazoGuardaAnos).toBe(5); // linha criada na primeira leitura
await salvarHotel(atorCom('hotel.configurar'), { ...h, nome: 'Pousada' });
expect((await obterHotel()).nome).toBe('Pousada');
expect(await contarLinhasHotel()).toBe(1);
await expect(salvarHotel(atorCom('hotel.configurar'), { ...h, prazoGuardaAnos: 0 })).rejects.toBeInstanceOf(ErroValidacao);
```

- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar**, com `id` fixo `CHECK (id = 1)` para garantir linha única.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(hotel): adiciona dados do estabelecimento`).

### Tarefa 7: Layout, telas de acesso e Playwright

**Files:**
- Create: `playwright.config.ts`, `src/ui/*` (botão, campo, tabela, diálogo, aviso de erro), `src/ui/menu.ts`, `src/app/login/page.tsx`, `src/app/trocar-senha/page.tsx`, `src/app/(painel)/layout.tsx`, `src/app/(painel)/page.tsx`, `src/app/(painel)/admin/usuarios/*`, `src/app/(painel)/admin/perfis/*`, `src/app/(painel)/admin/hotel/*`, `src/app/(painel)/admin/auditoria/*`, `src/app/global-error.tsx`
- Test: `e2e/acesso.spec.ts`, `src/ui/menu.test.ts`

**Interfaces:**
- Consumes: serviços das Tarefas 4 a 6, `executarAcao`.
- Produces:
  - `itensDoMenu(permissoes: ReadonlySet<Permissao>): ItemMenu[]`
  - `<CampoForm>`, `<AvisoResultado resultado={...}>`, usado pelas telas das próximas fases
  - `e2e/ajuda.ts` com `entrarComo(page, perfil)`

- [ ] **Passo 1: Escrever os testes que falham.**

```ts
// unit
expect(itensDoMenu(new Set(['quartos.ver'])).map((i) => i.rota)).toEqual(['/quartos']);

// e2e
test('login, troca obrigatória de senha e saída', async ({ page }) => { /* entra com senha temporária,
  tenta abrir /admin/usuarios, espera URL /trocar-senha; troca; chega ao painel; sai; volta a /login */ });
test('governança não acessa administração', async ({ page }) => { /* entrarComo governança;
  menu sem "Usuários"; goto /admin/usuarios mostra "Acesso negado" */ });
test('senha errada mostra mensagem no formulário', async ({ page }) => {});
test('em 360 px o menu vira gaveta e não há rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); /* ... */
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
```

- [ ] **Passo 2: Rodar e ver falhar.** `npm run test:e2e`. Esperado: FAIL.
- [ ] **Passo 3: Implementar.** O layout do painel chama `obterAtor`, redireciona a `/trocar-senha` se necessário e monta o menu. Direção visual: sóbria e densa, para uso diário, com fonte legível e foco de teclado visível. O Playwright usa `webServer` com `npm run dev` apontando para o banco de teste.
- [ ] **Passo 4: Rodar e ver passar.** Esperado: PASS.
- [ ] **Passo 5: Avisar o usuário** (sugestão: `feat(ui): adiciona layout e telas de acesso`).

### Tarefa 8: CI e imagem de produção

**Files:**
- Create: `.github/workflows/ci.yml`, `Dockerfile`, `.dockerignore`, `docker-compose.prod.yml`, `Caddyfile`, `.env.prod.example`, `src/app/api/saude/route.ts`, `README.md` (seção de desenvolvimento)
- Test: `src/app/api/saude/saude.int.test.ts`

**Interfaces:**
- Produces: `GET /api/saude` responde 200 com `{ ok: true }` se o banco responde, e 503 se não responde.

- [ ] **Passo 1: Escrever o teste que falha** da rota de saúde, chamando o handler `GET()` e esperando status 200.
- [ ] **Passo 2: Rodar e ver falhar.** Esperado: FAIL.
- [ ] **Passo 3: Implementar** a rota, o `Dockerfile` multiestágio usando a saída `standalone`, com usuário sem privilégios, e o `docker-compose.prod.yml` com `app`, `db` e `caddy`. O serviço `app` roda `db:migrar` antes de iniciar. O `Caddyfile` lê `DOMINIO` do ambiente.
- [ ] **Passo 4: Criar o CI.** GitHub Actions em `pull_request` e `push`: `npm ci`, serviço PostgreSQL, lint, typecheck, unit, int, build, e2e.
- [ ] **Passo 5: Verificar a imagem localmente.** Rodar `docker compose -f docker-compose.prod.yml up -d --build` com `DOMINIO=localhost` e, em seguida, `curl -k https://localhost/api/saude`. Esperado: `{"ok":true}`.
- [ ] **Passo 6: Avisar o usuário** (sugestão: `chore: adiciona CI e imagem de produção`), lembrando que o CI só roda depois do push.
