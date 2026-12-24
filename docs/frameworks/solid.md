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

Bindings are in `effector-solid`. They need Solid 1:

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
effector-solid 0.23 does not build with Solid 2, and the Solid template of Vite now has it. In such a project install `solid-js@1` and `vite-plugin-solid`, remove `@solidjs/web` and `@solidjs/vite-plugin`, and set `"jsxImportSource": "solid-js"` in `tsconfig.app.json`.
:::

## Server rendering

The model and the way values get into HTML are in [Server rendering](../guide/ssr.md).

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

A middleware makes one scope for a request, and `getScope` finds it:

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

The root of the router gives the scope to all pages:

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

The script with the values goes after `{children}` and before `{scripts}`. Use `innerHTML`: Solid escapes text inside `<script>`.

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

## Keep in mind

`<Gate />` of effector-solid 0.23 does not open inside of `<Provider>`. `useGate` works.
