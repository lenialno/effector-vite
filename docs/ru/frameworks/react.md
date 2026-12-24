---
description: 'effector в приложении на React и Vite 8: конфиг, React Compiler и серверный рендеринг со значениями сторов в браузере.'
---

# React

Добавьте плагин, и юниты effector получат sid и имена. Приложению без сервера больше ничего не нужно. Если страницу рендерит сервер, значения сторов в браузер переносят две точки входа, их код ниже.

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

Привязки лежат в `effector-react`:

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

React Compiler работает рядом с плагином в обоих вариантах `@vitejs/plugin-react`:

```ts
// oxc-transform-react
plugins: [effector(), react({ compiler: true })]

// @rolldown/plugin-babel with babel-plugin-react-compiler
plugins: [effector(), react(), babel({ presets: [reactCompilerPreset()] })]
```

`effector/babel-plugin` не нужен ни в одном из них.

## Серверный рендеринг

Сервер создаёт скоуп, заполняет его и возвращает HTML вместе со значениями. Браузер создаёт скоуп из этих значений. Модель и то, как значения попадают в HTML, описаны на странице [Серверный рендеринг](../guide/ssr.md).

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
  document.getElementById('app')!,
  <Provider value={scope}>
    <App />
  </Provider>,
)
```

`useUnit` берёт скоуп из `<Provider>`:

```tsx
// src/App.tsx
import { useUnit } from 'effector-react'
import { $item } from './model'

export function App() {
  const item = useUnit($item)
  return <h1>{item?.title}</h1>
}
```

Если у роутера свой сервер, смотрите [React Router и TanStack Start](./react-router.md) или [Vike](./vike.md).
