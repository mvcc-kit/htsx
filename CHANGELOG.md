# Changelog

Regras e fluxo: [`RELEASING.md`](RELEASING.md).

## 0.1.14-beta (26/12/2026)

### Adicionado

- `NativeDialog` e `NativeMenu` em `htsx/primitives`: diálogo e lista de ações só com recursos do navegador, com CSP sem `unsafe-eval`. A página deixa de baixar o Alpine e o plugin `focus` (81.986 bytes) se nada mais usar os dois. `NativeDialogFallback` cobre navegador sem `commandfor` ou `closedby`.
- `<Head speculationRules>` e `<Navigation speculationRules>`: o próprio navegador pré-carrega os links (Speculation Rules), com as mesmas exclusões do pré-carregamento do htsx. Desligado por padrão.
- `Image`: `widths` e `buildSrc` geram o `srcset`.
- `sseResponse(gen, { heartbeatMs })`: manda um comentário no intervalo, para proxy e CDN não cortarem um fluxo parado.
- Tipos: `closedby` em `<dialog>`.

### Melhorado

- `<Image priority>` põe um `<link rel="preload">` no `<head>`, com o mesmo `srcset`, `sizes` e `crossorigin` da imagem. Dentro de `<picture>`, troque `priority` por `loading="eager" fetchpriority="high"`: o preload baixaria também a imagem que o `<source>` substitui.

### Corrigido

- `sseResponse` com `signal` já abortado fecha na hora. Antes, o gerador rodava assim mesmo.

## 0.1.13-beta (26/12/2026)

### Adicionado

- `bun run metrics`: mede tempo e tamanho de cada versão e guarda em `benchmarks/`. `--compare 0.1.12-beta 0.1.13-beta` mostra a diferença. Os números abaixo saem dali.
- Modo Bun: compressão Brotli quando o navegador aceita; senão, gzip, como antes.

### Melhorado

- Página com layout no modo Bun: de 71,9 para 21,7 µs. Parcial do `<Outlet>`: de 51,5 para 7,2 µs. O maior ganho vem do `ETag`, que no Bun usa `Bun.hash` no lugar do SHA-256. No Cloudflare, continua o SHA-256.
- Rotas com parâmetro são indexadas pelo primeiro segmento: 404 num app com 202 rotas cai de 7,8 para 4,0 µs. A ordem de escolha das rotas não muda.
- Texto com caracteres a escapar: de 0,42 para 0,27 µs. Texto sem nada para escapar ficou um pouco mais lento (de 0,10 para 0,13 µs), mas uma tabela de 500 linhas cai de 842 para 683 µs.
- Cache de compressão do modo Bun: cheio, tira o item menos usado. Antes, esvaziava tudo.

## 0.1.12-beta (20/12/2026)

### Adicionado

- `assetWithRange(request, env.ASSETS)` em `htsx/adapter-cloudflare`: serve vídeo e áudio do Static Assets com `Range` (206, 416, `If-Range`). Com intervalo, o arquivo é lido na memória do Worker (o Static Assets aceita até 25 MiB por arquivo). Se o Static Assets passar a responder 206, a resposta segue como veio.

### Corrigido

- Vídeo de `static/` publicado no Cloudflare não pulava para um trecho ainda não baixado: o Static Assets ignora `Range` e devolve o arquivo inteiro, então arrastar a linha do tempo voltava ao começo (no `dev`, com o Bun, funcionava). O `SKILL.md` mostra como passar a mídia pelo Worker só nesses caminhos.
- Tipos: `controlslist` e `disableremoteplayback` em `<video>` e `<audio>`, e `disablepictureinpicture` em `<video>`.

## 0.1.11-beta (17/12/2026)

### Corrigido

- Corpo acima do `bodyLimit` (413) e formulário enviado por outro site (403) respondem com a `errorPage` e os `securityHeaders` do app. Antes, saía um texto cru, fora do visual do site. Quem aceita só JSON continua recebendo `{ message }`.

## 0.1.10-beta (16/12/2026)

### Adicionado

- `contentSecurityPolicy({ styleAttributes, styles, fonts })`. `styleAttributes: true` libera só o atributo `style` (`style-src-attr 'unsafe-inline'`), que é o que `style={{...}}` gera; `<style>` continua exigindo nonce. `styles` e `fonts` aceitam origens de CSS e de fonte de outro domínio.

### Corrigido

- Com a CSP pronta, todo `style={{...}}` era ignorado pelo navegador, sem aviso, e não havia como liberar fonte de outro domínio (caía no `default-src 'self'`).
- `CHANGELOG.md`: volta o título da 0.1.8-beta, que tinha sumido.

## 0.1.9-beta (01/12/2026)

### Adicionado

- `htsx/primitives`: `Dialog` (também gaveta lateral, com `side`), `Menu` e `Tabs`, sem estilo e acessíveis. API composta como a do Radix; teclado e foco como os do React Aria (foco preso no diálogo, Esc e clique no fundo fecham e devolvem o foco, setas, Home e End no menu e nas abas). Rodam no Alpine, sem script próprio, então servem com CSP sem `unsafe-inline`. Os ids de ARIA são criados no navegador (`x-id`/`$id`) e o estado sai em `data-state` para o CSS. O `Dialog` usa o plugin `focus` (`head({ alpine: { plugins: ['focus'] } })`).
- `htsx/testing`: `key()` (Escape, Enter, Tab, Space, setas, Home, End), `viewport()` e `open({ mobile })` com toque e escala 2x, e `screenshot({ fullPage })`. No modo celular, `press()` toca e espera o clique que o Chrome gera.

### Corrigido

- Tipos: `<datalist>` e o atributo `type` de `<style>` (o Tailwind no navegador usa `type="text/tailwindcss"`). Antes davam erro de compilação.

## 0.1.8-beta (19/11/2026)

### Adicionado

- `vendor` no `cloudflareAdapter` (`true`, `'navigation'` ou `false`) e no `staticAdapter` (também `'auto'`), repassado no `build` e no `dev`. Antes só dava para escolher chamando `buildCloudflare`/`buildStatic` direto; pelo `htsx.config.ts`, o vendor inteiro ia sempre, mesmo em site que não usa Alpine nem htmx.
- Sem vendor copiado, o `_headers` do Cloudflare não ganha mais a regra de cache para a pasta do vendor.

## 0.1.7-beta (17/11/2026)

### Adicionado

- `head({ scripts, styles })` aceita `integrity` e `crossorigin` no objeto, para script e CSS de outro domínio com SRI. Com `integrity` e sem `crossorigin`, sai `crossorigin="anonymous"`. Antes, só dava para escrever a tag à mão.
- `styles` aceita objeto `{ href, integrity?, crossorigin? }`, além de string.

## 0.1.6-beta (14/11/2026)

### Segurança

- `htmxResponse({ redirect })` recusa `javascript:` e outros esquemas perigosos, como `redirect()` e `event.htmx` já faziam. Antes, a URL ia direto para o `HX-Redirect`, que o htmx abre com `location.href`.

### Corrigido

- Worker: o 308 de página pré-renderizada com acento põe no `Location` o caminho codificado. Antes, ia o caminho decodificado (`/olá`), que não cabe no cabeçalho.
- `applyMeta` troca a tag escrita à mão com `&` ou aspas no valor. Antes, o valor escapado no HTML (`&amp;`) não era reconhecido, e a tag ficava duplicada.
- Worker: o 308 de página pré-renderizada segue o `trailingSlash` do app. Antes, sempre tirava a barra, e com `trailingSlash: 'always'` o Worker e o app redirecionavam um para o outro.
- Atributo com objeto ou lista usa o nome traduzido: `x-bind-class={{ ... }}` sai como `x-bind:class`, `x-transition_enter={[...]}` como `x-transition.enter` e `className` como `class`. Antes, saía o nome cru, e o Alpine ignorava o atributo.
- Página sem layout que devolve `<html>` responde com `Vary` nos cabeçalhos do htmx. Antes, um cache compartilhado podia entregar a versão sem `<!DOCTYPE html>` a uma navegação normal.
- Cookie com `maxAge` que não é número finito, ou com `expires` inválido, vira erro no modo estrito, com a correção. Antes, saía `Max-Age=NaN`, e o navegador tratava o cookie como de sessão.
- `htsx/testing`: os pedidos ao Chrome falham com mensagem clara quando a conexão fecha. Antes, o teste ficava parado até o tempo limite.

### Melhorado

- `cache()` guarda a promessa, como o `cache()` do React: chamadas simultâneas iguais rodam a função uma vez só. Erro continua fora do cache.
- `cache()` acima de `maxSize` roda a função sem guardar, e a página não quebra mais. No modo estrito, vira erro com a correção.
- Mensagens de erro de `useContext`, `flash`, `storeInit`, `htmx-detect` e `htsx/testing` começam com `htsx:` e estão em português, como as demais.

### Mudanças de quebra

- `flash.parse` aceita o token por 120 segundos, o mesmo prazo do cookie de `flash.setCookie`. Antes, aceitava por 300. O que fazer: para manter o prazo antigo, passar `maxAge: 300` a `flash.parse`.

## 0.1.5-beta (04/11/2026)

### Corrigido

- `inlineStyles` mantém o `media` do link. Antes, um CSS de impressão passava a valer na tela.
- `applyMeta` troca só a tag escrita à mão com o mesmo `media`. Antes, a tag com `media` nunca era trocada, e a sem `media` podia apagar a que tinha.
- `applyMeta` não confunde `data-name` com `name`.

### Mudanças de quebra

- `inlineStyles` recusa CSS com endereço relativo, porque dentro do HTML ele contaria a partir da página. O que fazer: usar um caminho a partir da raiz, como `url(/x.png)`.
- `inlineStyles` e `fingerprintAssets` recusam arquivo que nenhum HTML cita, sem alterar nada. Antes, o arquivo era apagado ou movido em silêncio. O que fazer: citar o arquivo em um `href` ou `src` de HTML, ou tirá-lo da lista.

## 0.1.4-beta (03/11/2026)

### Adicionado

- `inlineStyles(outDir, files)` em `htsx/adapter-static`: põe o CSS pequeno dentro de cada HTML, para a primeira visita não esperar outro download, e devolve os hashes para a CSP.

## 0.1.3-beta (03/11/2026)

### Melhorado

- `applyMeta` põe `charset`, `viewport` e `<title>` no começo do `<head>`, antes de CSS e scripts e de tags escritas à mão.

## 0.1.2-beta (03/11/2026)

### Adicionado

- `fingerprintAssets(outDir, files)` em `htsx/adapter-static`: põe o hash no nome dos arquivos do projeto e atualiza os HTML, para o host dar cache longo sem misturar versões depois de um deploy.

### Corrigido

- `Meta` não junta mais tags de mesmo nome com `media` diferente, como `theme-color` no claro e no escuro.

## 0.1.1-beta (03/11/2026)

### Adicionado

- `src/server.ts` como `main` do wrangler no modo Cloudflare: recebe cada requisição antes das rotas, que vêm geradas em `.htsx/server.ts`, e também exporta Durable Objects, `scheduled` e `queue`.
- `routes.fetch(request, env, ctx, { locals })`: o que o servidor calcula chega às rotas em `event.locals`.
- `cloudflareAdapter({ server, wranglerBin })`.

### Melhorado

- `bun htsx.config.ts dev` no Cloudflare roda no workerd pelo `wrangler dev`, sem build. Rota nova, código e `static/` se atualizam sozinhos.
- O wrangler passa a empacotar o Worker, então o `build` só prepara os assets e as páginas prontas.
- O `dev` mostra a pilha do erro; `wrangler deploy` nunca, mesmo com `NODE_ENV=development`.
- O `dev` e o `build` recusam `tsconfig.json` com JSX errado, que só cairia em produção.
- `.htsx/routes.ts` e `.htsx/server.ts` só são gravados se mudaram, e o `dev` recarrega menos.
- `cloudflareAdapter({ wranglerBin: 'wrangler' })` aceita nome solto, vindo do PATH.

### Corrigido

- Um `sync` depois do `build`, como o `loadApp()` dos testes, não apaga mais a lista de páginas prontas.

### Segurança

- `event.locals` é copiado a cada requisição: objeto fixo passado em `respond(request, { locals })` não vaza entre requisições.

### Mudanças de quebra

- O build não gera mais `_worker.js`. No `wrangler.jsonc`, troque `"main": ".htsx/cloudflare/_worker.js"` por `"main": "src/server.ts"` ou, sem esse arquivo, por `"main": ".htsx/server.ts"`.
- `src/worker.ts` e `cloudflareAdapter({ worker })` saem. Passe o conteúdo para `src/server.ts`, com um `fetch` que chama `routes.fetch`.
- O `tsconfig.json` precisa de `"jsx": "react-jsx"` e `"jsxImportSource": "htsx"`, porque o wrangler lê o JSX dali.

## 0.1.0-beta (03/11/2026)

Primeira versão beta. A numeração recomeçou aqui: as versões anteriores foram apagadas, e o código é o mesmo da última delas.

### Adicionado

- JSX que vira HTML no servidor, sem React e sem dependências em runtime.
- htmx e Alpine vendorizados, com `<Head>`, `<Title>`, `<Meta>`, `<Link>` e `<Outlet>`.
- `defineApp`, com rotas por arquivo: `+page.tsx`, `+layout.tsx` e `+name.partial.tsx`.
- Parciais tipados com `partial()`, em `?/name`, `.get`, `.lazy` e `.respond`.
- `event.htmx`, `href` tipado, `<Image>`, `<UserContent>`, `localPath()`, formulários, flash e SSE.
- Adaptadores estático, Cloudflare e Bun, com prerender.
- `htsx/kit`, `htsx/store`, `htsx/testing`, `htsx/config` e `htsx/project`.
- `dev` com recarga do navegador e erro com a pilha.

### Melhorado

- Navegação sem recarregar a página: só o trecho muda, com pré-carregamento e cache.
- Acessibilidade na troca de página: anúncio ao leitor de tela e foco no conteúdo.
- Barra de carregamento, proteção contra envio duplo, foco no campo com erro e âncora preservada.
- Alpine sob demanda, com `vendor: 'auto'`, ETag, 304 e gzip no modo Bun.

### Segurança

- CSRF, `securityHeaders`, `bodyLimit`, `contentSecurityPolicy()` e `createNonce()`.
- `Vary` completo nas respostas do htmx, e resposta que grava cookie sai como `private, no-store`.
- `localPath()` para redirecionar só a caminhos locais, e prerender que recusa redirecionamento malformado.
