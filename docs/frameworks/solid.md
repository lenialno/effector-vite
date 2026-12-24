---
description: 'effector in Solid 1 and SolidStart on Vite 8: the config, server rendering, and what to do in a project with Solid 2.'
---

# Solid

Add the plugin, and units of effector get sids and names. An application without a server needs nothing else. For server rendering the code is below, for your own server and for SolidStart.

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
effector-solid 0.23 does not build with Solid 2, and the Solid template of Vite now has it. In such a project:

1. Remove `@solidjs/web` and `@solidjs/vite-plugin`, and only then install `solid-js@1` and `vite-plugin-solid`.
2. In `src/index.tsx` import `render` from `solid-js/web`.
3. In `tsconfig.app.json` set `"jsxImportSource": "solid-js"`.

:::

## Server rendering

The server makes a scope, fills it and returns HTML with its values. The browser makes a scope from these values. The model and the way values get into HTML are in [Server rendering](../guide/ssr.md).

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

`head` is the hydration script, hydration fails without it. In the code of your server take this block in place of the one from [Your own server](../guide/ssr.md#your-own-server):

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

Put `html` in last. A text from a user may contain `<!--values-->`: in another order the script gets there, and code of the user may run.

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

The root of the router gives the scope to all pages. Keep what your file already has, `<MetaProvider>` for example, inside `<Provider>`:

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

The script with the values goes after `{children}` and before `{scripts}`. Use `innerHTML`: in `<script>window.__VALUES__ = {json}</script>` Solid puts a comment before the value, and the script breaks. Solid does not escape text inside `<script>`, so keep the `replace`. Keep the tags that your file already has in `<head>`:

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

- The middleware does not run on navigation in the browser, so the page gets no new data. Call the event of the model in the component of the page, inside `createEffect` that reads the parameters of the route. Without `createEffect` a change of the parameters sends no request. On the first load it runs in the browser too and repeats the request of the server.
- Load data in the middleware. If a store changes later, in a resource inside `<Suspense>`, its value is not sent to the browser.
- `<Gate />` of effector-solid 0.23 does not open inside of `<Provider>`. `useGate` works.

Which stores must not be sent: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser).
