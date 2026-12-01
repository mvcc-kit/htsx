# Tarefas do htsx

Marque `[x]` ao terminar, no mesmo commit da mudança.

## P0. Segurança (antes de qualquer uso em produção)

- [x] Falha 1 (alta): componente que devolve texto comum sai sem escape. O retorno passa pelo mesmo caminho dos filhos; só `HtmlSafeString` passa direto. Teste que falhava antes em `__tests__/security.test.ts`.
- [x] Falha 2 (alta): texto dentro de `<script>` ou `<style>` consegue fechar a tag. Ali só aceitar `raw()` ou `HtmlSafeString`; texto comum vira erro. Teste que falhava antes.
- [x] Falha 3 (média): `aria-expanded={true}` sai sem valor e `aria-hidden={false}` some. Em `aria-*` e `data-*`, booleano vira `"true"` ou `"false"`. Teste que falhava antes.
- [x] Teste de entrada aleatória para o retorno de componentes e para filhos de `<script>` e `<style>`.
- [x] Falha 1 também na raiz: a string devolvida pela função de `renderPage`, `renderToString` e `htmxResponse` é escapada.
- [ ] Antes de corrigir a falha 1, conferir se algum app que usa o htsx devolve, de um componente, texto vindo de entrada externa.

## P1. Mais fácil para a IA

- [x] Modo estrito (`HTSX_STRICT=1`, sempre ligado nos testes): objeto, `Date`, `bigint`, atributo inválido, `on*` bloqueado e URL trocada por `#` viram erro com o nome do problema e a correção (falhas 4 e 5).
- [x] Tipos reais em `IntrinsicElements`: atributos HTML por elemento, mais `hx-*`, `x-*`, `$*`, `aria-*` e `data-*`. `clas=` passa a dar erro de compilação.
- [x] Exportar o tipo `Children` e aceitar `children?: Children`, acabando com `children as JSX.Element`.
- [x] Uma fonte de documentação: `SKILL.md` como fonte, `llms.txt` gerado dele, exemplos rodando como teste. Resolver a repetição entre `README.md`, `SKILL.md`, `llms.txt` e `PLAN.md`.
- [x] Falha 7 (baixa): `README.md` manda `bun add htsx`, mas o pacote é privado do workspace.

## P2. Testar interatividade como usuário, sem dependência

- [x] Consultas ao HTML do servidor com `HTMLRewriter`: `page.text()`, `page.byTestId()`, `page.attr()`.
- [x] Navegador real pelo Chrome DevTools Protocol com o `WebSocket` nativo do Bun: `type`, `press`, `waitFor`, `inspect` e `screenshot`. Seletores por texto, `id:` e `data-testid`; espera por condição, sem `sleep`.
- [x] Inspetor só em desenvolvimento: `window.__htsx.inspect()` devolve o estado do Alpine em JSON e `__htsx.set(caminho, valor)` altera.

## P3. Alpine e htmx sem CDN

- [x] Cópia própria em `vendor/`, com versão e sha256 num arquivo de pinos, e teste que confere o hash (falha 6).
- [x] `head()` aceita caminho local e emite `integrity` quando usar CDN.

## P4. Signals com Alpine (futuro)

- [x] `defineStore({ state, derived, actions })` tipado em TypeScript, empacotado pelo `Bun.build`: `$state` vira propriedade, `$derived` vira getter, `$effect` vira `Alpine.effect`.
- [x] Servidor emite só o estado inicial com `safeJson`; tipos iguais no servidor e no cliente.
- [x] Testes de derivados sem navegador.

## P5. Design system separado do núcleo

- [x] Tokens e componentes base (Button, Field, Panel, Badge) num pacote à parte, por exemplo `htsx-ui`.
- [x] Checagem que impede `src/` de importar desse pacote.

### Primitivos (01/12/2026)

- [x] `htsx/primitives`: `Dialog` (também gaveta lateral), `Menu` e `Tabs`, sem estilo, acessíveis, sobre o Alpine, com testes no navegador real.
- [x] Testes no navegador: `key()`, `viewport()` com modo celular (`mobile`) e `screenshot({ fullPage })`.
- [x] Modo celular: `press()` toca (touchStart/touchEnd) e espera o clique; `fullPage` aumenta a janela e volta, em vez de `captureBeyondViewport`, que travava o `requestAnimationFrame` no celular.
- [x] Tipos: `<datalist>` e `type` em `<style>` (o Tailwind no navegador usa `type="text/tailwindcss"`).
- [ ] Investigar: no modo celular, depois de `key('Escape')` num menu aberto por toque, o toque seguinte encontra o menu ainda aberto por dentro (só nessa sequência de teste; no desktop não acontece).
- [ ] Próximos primitivos quando um app pedir: `Popover`, `Tooltip`, `Collapsible`, `Toast`, `Select`/`Combobox`.
- [ ] Componentes estilizados (estilo shadcn) sobre os primitivos, em `htsx-ui` / `htsx/component`.

### Evolução futura: Components

- [ ] Evoluir a UI atual (`htsx-ui`, em `ui/`) para **Components**, com entrada pública `htsx/component`.
- [ ] Avaliar o catálogo e os padrões do [GPUI Kit Components — https://gpui-kit.com/component](https://gpui-kit.com/component) como referência para oferecer componentes equivalentes; o conjunto de componentes ainda está em aberto.
- [ ] Oferecer componentes com estilos habilitados ou desabilitados, mantendo padrões consistentes de uso. Com os estilos habilitados, permitir ampla personalização e padronização visual entre os componentes.

## P6. Placar

- [x] `bun run scorecard`: número de testes, tamanho minificado, o que ainda some sem aviso e pendências desta lista.
- [x] Teto de tamanho que falha o CI se crescer sem explicação.

## P7. Modos de entrega (estático e Cloudflare Workers)

Análise e origem de cada item: [`docs/sveltekit-analise.md`](docs/sveltekit-analise.md).

- [x] Núcleo do app sem plataforma: `defineApp`, `route` com params tipados, `load`, ações, `fail`/`redirect`/`error`, `handle`/`sequence`/`handleError`, cookies, CSRF, `trailingSlash`.
- [x] Prerender com crawler de links, `entries()` e falha em link quebrado, endpoint sem extensão e rota não alcançada.
- [x] Modo estático (`buildStatic`), que falha listando as rotas dinâmicas, como o adapter-static.
- [x] Modo Cloudflare Workers (`cloudflare`, `buildCloudflare`), com checagem do wrangler, `_headers`/`_redirects`, `.assetsignore`, manifesto e `cloudflarePlatform`.
- [x] Regra "lógica separada da implementação" no `AGENTS.md`, conferida em `__tests__/layers.test.ts`.
- [ ] Códigos de erro com link para a seção do `SKILL.md` (como `svelte.dev/e/kit/<código>`).
- [x] Rotas por arquivos (opcional): `+page.tsx`, `+page.server.ts`, `+layout.tsx`, `+layout.server.ts` com `parent()`, `+server.ts`, `+error.tsx`, grupos, `src/params`; o sync do `htsx.config.ts` gera o manifesto e os tipos `./$types`.
- [ ] Testar o Worker no `workerd` de verdade. Hoje é testado com `assetsFromDir` e `env` simulado; o `wrangler` entraria como dependência de desenvolvimento, que precisa do pedido do dono.
- [ ] Streaming de `load` (promessas resolvidas depois do primeiro byte).
- [x] Mesma suíte de testes de rota contra `app.respond`, contra o build estático e contra o Worker (`modes(app)` em `htsx/testing`).

## P8. Sem CLI: configuração como no SvelteKit

- [x] `htsx.config.ts` (`defineConfig`, `staticAdapter`/`cloudflareAdapter`/`bunAdapter`); o próprio arquivo roda `dev`, `build`, `start` e `sync`.
- [x] `src/hooks.server.ts` (`handle`, `handleError`, `context`) e `src/server.ts` como `main` do wrangler (Durable Objects, `scheduled`, `queue`).
- [x] Modo Cloudflare sem `_worker.js`: o wrangler empacota o `src/server.ts`, e o `dev` roda no workerd sem build; tipos `./$types` em `.htsx/types`.
- [x] Modo servidor Bun (`serve`, `start`).
- [x] `event.platform` igual em dev, testes e prerender: emulado pelo `wrangler.jsonc` (com o wrangler do projeto, D1/R2/KV locais reais; sem ele, `vars` e `.dev.vars`).
- [x] Testado no `workerd` real (`wrangler dev` no `src/server.ts`) e com `getPlatformProxy` (D1/R2/KV locais), com o wrangler instalado à parte; `__tests__/wrangler.test.tsx` roda com `HTSX_WRANGLER_NODE_MODULES`.
- [ ] Durable Objects locais no dev (o `getPlatformProxy` precisa do script com a classe).

## P17. Performance com segurança (03/11/2026)

- [x] SSE sem corte por ociosidade no modo Bun; `idleTimeout`.
- [x] gzip com teto e sem guardar resposta com cookie; `etag: false`.
- [x] Prerender recusa cookie e redirecionamento com quebra de linha; `/logout` fora do pré-carregamento.
- [ ] SSE atrás de proxy: mandar comentário periódico, porque CDN e Nginx também fecham conexão parada.

## P16. Qualidade, segunda rodada (03/11/2026)

- [x] Sem `Suspense`; mensagens de erro todas com o prefixo `htsx:`; fixtures em inglês.
- [x] TypeScript com `noUncheckedIndexedAccess`, `noImplicitOverride` e `noFallthroughCasesInSwitch`.

## P15. Experiência (03/11/2026)

Base: SvelteKit (live region e foco após navegar) e Next.js (`loading`, `next/image`, rotas tipadas).

- [x] `redirect()` com htmx sem destruir o layout; anúncio e foco; barra de carregamento; envio duplo; foco no erro; âncora; sem rede.
- [x] `partial.lazy`, `href`, `<Image>`, recarga no `dev` e pilha do erro.
- [ ] Título com modelo (`%s · Site`): o layout não roda na resposta parcial, então o modelo precisa viver na rota.

## P14. Segurança, segunda auditoria (03/11/2026)

Base: CVE-2023-29003 e CVE-2023-29008 (SvelteKit), CVE-2025-29927 (Next.js) e a documentação do htmx.

- [x] `Vary` completo; `private, no-store` com cookie; `bodyLimit`; symlink; flash com validade; 404 de ação sem lista.
- [x] `contentSecurityPolicy()`, `createNonce()`, `localPath()` e `<UserContent>`.
- [ ] Atualizar o htmx e o Alpine exige `bun run vendor`, com revisão do dono.

## P13. Qualidade de código (03/11/2026)

- [x] `src/crypto.ts`, `src/patterns.ts`, `src/env.ts` e `HX_REQUEST`: uma definição só.
- [x] `src/app/request.ts` e `src/app/response.ts`: regras fora de `app.ts`.
- [x] `<Form>` sem props descartadas; sem `build.ts`; `ErrorBoundary` e `prerender` mais simples.

## P12. Performance (03/11/2026)

- [x] `bun run bench`: benchmark reproduzível do render e de `respond`.
- [x] Render 2x mais rápido: `HtmlSafeString` sem herdar de `String`, sem cópia de props, sem objeto de contexto por elemento, com cache de nomes de atributo e de elemento.
- [x] `<Title>`, `<Meta>` e `<Link>` sem promessa quando o conteúdo é síncrono; cookies e `event.htmx` sob demanda; resposta sem cópia para cabeçalhos.
- [x] Modo Bun: gzip com cache por versão e `ETag`/304 em arquivos.
- Sem índice de rotas: 200 rotas com parâmetro não mudam o tempo de forma mensurável (medido).
- Streaming de HTML: ver o item de streaming de `load` em P7. Muda o tratamento de erro e de redirecionamento.

## P11. Auditoria de segurança (02/11/2026)

Testes em `__tests__/hardening.test.tsx`.

- [x] Open redirect por `//site/` no ajuste de barra final.
- [x] `javascript:` em `redirect()`, `event.htmx.redirect` e `location`, que o htmx executaria.
- [x] Atributos de URL com qualquer capitalização (`formAction`, `HREF`) e `data`, `poster`, `xlink:href` e outros.
- [x] XSS em `Suspense` com texto comum; token CSRF sem o id da sessão; injeção por CR em SSE.
- [x] Nome de elemento, função em atributo, `;` em CSS, atributos de cookie, cookie repetido e `constructor`.
- [x] Prerender não grava fora da saída; `inspector()` some em produção; `handleError` que falha; cabeçalhos de segurança.
- [x] `Suspense` removido: o registro vivia em uma requisição e o pedido do cliente era outra; `partial.lazy` resolve o caso.
- [x] Teto de corpo de requisição em qualquer modo (`bodyLimit`).

## P10. Modo framework do htmx

- [x] `htsx/kit` e `partial()`: componente tipado com URL própria (`?/name`), `+name.partial.tsx`, `input` com Standard Schema, `guard` e `load` dos layouts antes do parcial.
- [x] `event.htmx`: leitura do pedido e comandos da resposta.
- [x] `<Head>` mais seguro por padrão: `allowEval: false`, e `fail()` com 400 ou 422 aparece na tela.
- [x] Parciais em arquivo no build estático.
- [x] `<Outlet preload>`: pré-carrega parciais em arquivo, com cache do host, sem baixar duas vezes.
- [x] Alpine sob demanda, `vendor: 'auto'` e `ETag` nas páginas renderizadas.
- [x] `HX-Location` no lugar de `HX-Redirect` em `redirect()` dentro de um layout com `Outlet`.
- [ ] Morph (`idiomorph`), para manter foco e estado do Alpine na troca. Exige copiar mais uma biblioteca para `vendor/`.

## P9. Navegação fluida na raiz

- [x] `<Head>` com htmx, Alpine e navegação por padrão, e `<Outlet>`: navegação troca só o conteúdo, parcial no servidor e no estático, testado no Chrome real.
- [x] Pedido de restauração de histórico recebe a página inteira (saía sem layout).
- [x] Entrada `/meta`: `Title`, `Meta`, `Link`, `Htmx`, `Alpine` e `Navigation` de qualquer componente para o `<head>`, com as regras em `src/meta/logic.ts`.
- [x] `Navigation` e `head({ navigation })`: transição nativa entre páginas, pré-carregamento de links e htmx com a mesma transição, com ou sem `defineApp`, testado no Chrome real com CSP estrita.
- [x] Página sem `layout` que devolve `<html>` completo sai com `<!DOCTYPE html>` (saía em modo de compatibilidade).
