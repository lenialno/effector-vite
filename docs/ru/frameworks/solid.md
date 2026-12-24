---
description: 'effector в Solid 1 и SolidStart на Vite 8: конфиг, серверный рендеринг и что делать в проекте с Solid 2.'
---

# Solid

Добавьте плагин, и юниты effector получат sid и имена. Приложению без сервера больше ничего не нужно. Для серверного рендеринга ниже есть код, для своего сервера и для SolidStart.

::: code-group

```ts [Solid]
import effector from '@lenialno/effector-vite'
import solid from 'vite-plugin-solid'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), solid({ ssr: true })],
})
```

```ts [SolidStart]
import effector from '@lenialno/effector-vite'
import { solidStart } from '@solidjs/start/config'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    effector(),
    solidStart({ middleware: './src/middleware.ts' }),
    nitro(),
  ],
})
```

:::

Привязки лежат в `effector-solid`. Им нужен Solid 1:

::: code-group

```bash [npm]
npm install effector effector-solid solid-js@1
```

```bash [pnpm]
pnpm add effector effector-solid solid-js@1
```

```bash [yarn]
yarn add effector effector-solid solid-js@1
```

```bash [bun]
bun add effector effector-solid solid-js@1
```

:::

::: warning Solid 2
effector-solid 0.23 не собирается с Solid 2, а в шаблоне Vite для Solid сейчас именно он. В таком проекте:

1. Уберите `@solidjs/web` и `@solidjs/vite-plugin` и только потом установите `solid-js@1` и `vite-plugin-solid`.
2. В `src/index.tsx` импортируйте `render` из `solid-js/web`.
3. В `tsconfig.app.json` поставьте `"jsxImportSource": "solid-js"`.

:::

## Серверный рендеринг

Сервер создаёт скоуп, заполняет его и возвращает HTML вместе со значениями. Браузер создаёт скоуп из этих значений. Модель и то, как значения попадают в HTML, описаны на странице [Серверный рендеринг](../guide/ssr.md).

```tsx
// src/entry-server.tsx
import { allSettled, fork, serialize } from 'effector'
import { Provider } from 'effector-solid'
import { generateHydrationScript, renderToStringAsync } from 'solid-js/web'
import { App } from './App'
import { appStarted } from './model'

export async function render(id: number) {
  const scope = fork()
  await allSettled(appStarted, { scope, params: { id } })
  const html = await renderToStringAsync(() => (
    <Provider value={scope}>
      <App />
    </Provider>
  ))
  return { html, head: generateHydrationScript(), values: serialize(scope) }
}
```

В `head` лежит скрипт гидрации, без него гидрация падает. В коде сервера возьмите этот блок вместо блока из раздела [Свой сервер](../guide/ssr.md#свои-сервер):

```ts
const { html, head, values } = await render(id)
const json = JSON.stringify(values).replace(/</g, '\\u003c')
const page = template
  .replace('</head>', () => `${head}</head>`)
  .replace(
    '<!--values-->',
    () => `<script>window.__VALUES__ = ${json}</script>`,
  )
  .replace('<!--app-->', () => html)
```

Вставляйте `html` последним. В тексте от пользователя может быть `<!--values-->`: при другом порядке скрипт попадёт туда, и чужой код может выполниться.

```tsx
// src/entry-client.tsx
import { fork } from 'effector'
import { Provider } from 'effector-solid'
import { hydrate } from 'solid-js/web'
import { App } from './App'

const scope = fork({ values: window.__VALUES__ })
hydrate(
  () => (
    <Provider value={scope}>
      <App />
    </Provider>
  ),
  document.getElementById('app')!,
)
```

## SolidStart

Middleware создаёт один скоуп на запрос, а `getScope` его находит:

```ts
// src/middleware.ts
import { createMiddleware } from '@solidjs/start/middleware'
import { allSettled, fork } from 'effector'
import { appStarted } from './model'

export default createMiddleware({
  onRequest: async event => {
    const { pathname, searchParams } = new URL(event.request.url)
    if (pathname.startsWith('/_')) return
    const scope = fork()
    event.locals.scope = scope
    const id = searchParams.get('id')
    if (id) await allSettled(appStarted, { scope, params: { id: Number(id) } })
  },
})
```

```ts
// src/scope.ts
import { fork } from 'effector'
import type { Scope } from 'effector'
import { getRequestEvent, isServer } from 'solid-js/web'

let clientScope: Scope | undefined

export function getScope(): Scope {
  if (isServer) return (getRequestEvent()!.locals.scope ??= fork())
  return (clientScope ??= fork({ values: window.__VALUES__ }))
}
```

Корень роутера передаёт скоуп всем страницам. Оставьте то, что уже есть в файле, например `<MetaProvider>`, внутри `<Provider>`:

```tsx
// src/app.tsx
import { Router } from '@solidjs/router'
import { FileRoutes } from '@solidjs/start/router'
import { Provider } from 'effector-solid'
import { Suspense } from 'solid-js'
import { getScope } from './scope'

export default function App() {
  return (
    <Router
      root={props => (
        <Provider value={getScope()}>
          <Suspense>{props.children}</Suspense>
        </Provider>
      )}>
      <FileRoutes />
    </Router>
  )
}
```

Скрипт со значениями стоит после `{children}` и перед `{scripts}`. Нужен именно `innerHTML`: в `<script>window.__VALUES__ = {json}</script>` Solid ставит перед значением комментарий, и скрипт ломается. Текст внутри `<script>` Solid не экранирует, поэтому оставьте `replace`. Теги, которые уже есть в `<head>` вашего файла, оставьте:

```tsx
// src/entry-server.tsx
// @refresh reload
import { createHandler, StartServer } from '@solidjs/start/server'
import { serialize } from 'effector'
import { getScope } from './scope'

const Values = () => {
  const json = JSON.stringify(serialize(getScope())).replace(/</g, '\\u003c')
  return <script innerHTML={`window.__VALUES__ = ${json}`} />
}

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          {assets}
        </head>
        <body>
          <div id="app">{children}</div>
          <Values />
          {scripts}
        </body>
      </html>
    )}
  />
))
```

## Что учесть

- При переходе в браузере middleware не запускается, и новых данных страница не получает. Вызовите событие модели в компоненте страницы внутри `createEffect`, который читает параметры маршрута. Без `createEffect` при смене параметров запроса не будет. При первой загрузке он сработает и в браузере и повторит запрос сервера.
- Загружайте данные в middleware. Если стор изменился позже, в ресурсе внутри `<Suspense>`, его значение в браузер не отправляется.
- `<Gate />` из effector-solid 0.23 не открывается внутри `<Provider>`. `useGate` работает.

Какие сторы нельзя отправлять: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
