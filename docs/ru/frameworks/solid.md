# Solid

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
effector-solid 0.23 не собирается с Solid 2, а в шаблоне Vite для Solid сейчас именно он. В таком проекте установите `solid-js@1` и `vite-plugin-solid`, уберите `@solidjs/web` и `@solidjs/vite-plugin` и поставьте `"jsxImportSource": "solid-js"` в `tsconfig.app.json`.
:::

## Серверный рендеринг

Модель и то, как значения попадают в HTML, описаны на странице [Серверный рендеринг](../guide/ssr.md).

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
    if (pathname.startsWith('/_') || pathname.includes('.')) return
    const scope = fork()
    event.locals.scope = scope
    const id = Number(searchParams.get('id'))
    await allSettled(appStarted, { scope, params: { id } })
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

Корень роутера передаёт скоуп всем страницам:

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

Скрипт со значениями стоит после `{children}` и перед `{scripts}`. Нужен именно `innerHTML`: текст внутри `<script>` Solid экранирует.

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

`<Gate />` из effector-solid 0.23 не открывается внутри `<Provider>`. `useGate` работает.
