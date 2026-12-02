# Korredor v2.1

Lista de compras mobile-first com calculadora em tempo real, categorização por corredores, histórico de preços, leitura rápida de etiqueta, autocomplete inteligente e sincronização opcional em nuvem.

## Evoluções implementadas

1. **Arquitetura modular + PWA Cache-First (100% estático)**
   - Módulos ES nativos (`js/core/*`, `js/ui/*`, `js/sync/*`) tipados com JSDoc (`js/types.js` + `jsconfig.json`), sem etapa de build ou servidor obrigatório.
   - `manifest.json`, ícones SVG/PNG (`icons/`) e Service Worker (`sw.js`) usando **apenas caminhos relativos** (`./index.html`, `./sw.js`, `./icons/icon-192.png`) para funcionar em subdiretórios do GitHub Pages (ex.: `usuario.github.io/korredor/`).
   - Estratégia **Cache-First** para navegação e assets locais: abre instantaneamente mesmo sem internet no corredor do supermercado.
   - Migração automática de dados do MVP v1 salvos em `localStorage`.
2. **Histórico de preços por produto**
   - Ao tocar em **Finalizar compra**, os preços dos itens no carrinho são gravados no histórico (`js/core/priceHistory.js`), substituindo registros do mesmo dia.
   - Comparativo **"última compra vs hoje"** direto em cada item (`▲` subiu / `▼` caiu / `=` mesmo preço) e painel completo com gráfico SVG (*sparkline*), mínimo, máximo e média (`js/ui/historyView.js`).
3. **Aprendizado do dicionário local**
   - Ao reclassificar um item manualmente para outro corredor, a preferência é salva em `state.userDict` (`learn()` em `js/core/categorizer.js`) e aplicada automaticamente nas próximas compras.
   - Gerenciável em **Menu (⋮) → Dicionário aprendido** (permite esquecer regras ou reaplicar categorias).
4. **Leitura rápida de etiqueta + autocomplete inteligente**
   - **Autocomplete (`js/core/suggestions.js`, `js/ui/composer.js`)**: sugestões ordenadas por *frecency* (frequência + recência), exibindo último preço e ignorando o que já está na lista, além de chips **"Sempre leva"**.
   - **Leitura rápida (`js/ui/labelMode.js`)**: percorre os itens pendentes na ordem dos corredores, com campo de preço ampliado, comparativo instantâneo com a última compra e lançamento de itens fora da lista.
5. **Backup e Compartilhamento Manual Leve + Sincronização opcional**
   - **Exportar/Importar JSON** e **Compartilhar lista via Link (URL Hash comprimida)** (`js/core/shareLink.js` com `CompressionStream` deflate-raw): monte a lista no PC, envie o link no WhatsApp e abra no celular escolhendo entre mesclar ou substituir, sem precisar de servidor ou conta.
   - **Sincronização opcional em nuvem (Supabase)**: compartilhamento em tempo real via Realtime Broadcast + Presence e persistência com *Last-Write-Wins (LWW)* e *tombstones* (`js/sync/supabase.js`, `js/core/sync-merge.js`).

## Estrutura do projeto

```text
korredor/
├── index.html
├── manifest.json
├── sw.js
├── jsconfig.json
├── icons/
├── js/
│   ├── app.js
│   ├── types.js
│   ├── core/        # Lógica pura (parser, categorizer, priceHistory, suggestions, listing, shareLink, store, sync-merge)
│   ├── ui/          # Views (listView, composer, labelMode, historyView, settingsView, summaryView, dom)
│   └── sync/        # Cliente Supabase carregado sob demanda
├── supabase/
│   └── schema.sql   # Tabela, trigger LWW e políticas RLS
└── tests/
    ├── index.html
    └── core.test.js
```

## Como executar

Por usar ES Modules e Service Worker, sirva a pasta por HTTP (qualquer servidor estático):

```sh
# Exemplos:
npx serve .
# ou
python -m http.server 8080
```

Abra `http://localhost:8080` no navegador. Para rodar os testes unitários no navegador, abra `http://localhost:8080/tests/index.html`.

## Configurar sincronização em nuvem (opcional)

1. Crie um projeto gratuito no [Supabase](https://supabase.com/).
2. No **SQL Editor** do projeto, execute [`supabase/schema.sql`](supabase/schema.sql).
3. No app, abra **Menu (⋮) → Lista Compartilhada (Tempo Real)**, informe a **URL do projeto** e a **Anon Key**, gere um **Código da lista** e toque em **Conectar**.
4. Compartilhe o código com a outra pessoa para editarem a mesma lista em tempo real.
