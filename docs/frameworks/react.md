# React

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

Bindings are in `effector-react`:

::: code-group

```bash [npm]
npm install effector effector-react
```

```bash [pnpm]
pnpm add effector effector-react
```

```bash [yarn]
yarn add effector effector-react
```

```bash [bun]
bun add effector effector-react
```

:::

This is all for an application without a server.

React Compiler works next to the plugin, in both setups of `@vitejs/plugin-react`:

```ts
// oxc-transform-react
plugins: [effector(), react({ compiler: true })]

// @rolldown/plugin-babel with babel-plugin-react-compiler
plugins: [effector(), react(), babel({ presets: [reactCompilerPreset()] })]
```

`effector/babel-plugin` is not needed in either.

## Server rendering

The model and the way values get into HTML are in [Server rendering](../guide/ssr.md).

```tsx
// src/entry-server.tsx
import { allSettled, fork, serialize } from 'effector'
import { Provider } from 'effector-react'
import { renderToString } from 'react-dom/server'
import { App } from './App'
import { appStarted } from './model'

export async function render(id: number) {
  const scope = fork()
  await allSettled(appStarted, { scope, params: { id } })
  const html = renderToString(
    <Provider value={scope}>
      <App />
    </Provider>,
  )
  return { html, values: serialize(scope) }
}
```

```tsx
// src/entry-client.tsx
import { fork } from 'effector'
import { Provider } from 'effector-react'
import { hydrateRoot } from 'react-dom/client'
import { App } from './App'

const scope = fork({ values: window.__VALUES__ })
hydrateRoot(
  document.getElementById('root')!,
  <Provider value={scope}>
    <App />
  </Provider>,
)
```

`useUnit` takes the scope from `<Provider>`:

```tsx
// src/App.tsx
import { useUnit } from 'effector-react'
import { $item } from './model'

export function App() {
  const item = useUnit($item)
  return <h1>{item?.title}</h1>
}
```

Do you use a router with its own server? See [React Router and TanStack Start](./react-router.md) or [Vike](./vike.md).
