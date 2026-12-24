---
description: 'effector в островах Astro: страница заполняет сторы на сервере, и у её островов в браузере один скоуп.'
---

# Astro

Страница Astro заполняет сторы на сервере, а острова показывают их в браузере. Плагин добавляет sid, по которым остров находит значения. Нужны ещё две вещи: файл, который создаёт скоуп, и проп со значениями. Плагин работает с Astro 7: в Astro 6 стоит Vite 7.

```ts
// astro.config.mjs
import react from '@astrojs/react'
import effector from '@lenialno/effector-vite'
import { defineConfig } from 'astro/config'

export default defineConfig({
  integrations: [react()],
  vite: { plugins: [effector()] },
})
```

Острова здесь на React. Для них нужны его интеграция, effector и привязки:

::: code-group

```bash [npm]
npm install @astrojs/react react react-dom effector effector-react
```

```bash [pnpm]
pnpm add @astrojs/react react react-dom effector effector-react
```

```bash [yarn]
yarn add @astrojs/react react react-dom effector effector-react
```

```bash [bun]
bun add @astrojs/react react react-dom effector effector-react
```

:::

Страница вычисляет значения и передаёт их каждому острову через проп. У всех островов страницы общий скоуп. `Date`, `Map` и `Set` в пропах Astro сериализует сам.

Страница и остров берут юниты из одной модели:

```ts
// src/model.ts
import { createEvent, createStore } from 'effector'

export const pageOpened = createEvent()
export const increment = createEvent()
export const $count = createStore(0)

$count.on(pageOpened, () => 5).on(increment, count => count + 1)
```

```ts
// src/scope.ts
import { fork } from 'effector'
import type { Scope } from 'effector'

export type Values = Record<string, unknown>

let pageScope: Scope | undefined
if (!import.meta.env.SSR) {
  /** <ClientRouter /> keeps modules, and the next page needs its own scope */
  document.addEventListener('astro:before-swap', () => {
    pageScope = undefined
  })
}

/** on the server: one scope for one object of values */
const scopes = new WeakMap<Values, Scope>()

export function getScope(values: Values): Scope {
  if (!import.meta.env.SSR) return (pageScope ??= fork({ values }))
  let scope = scopes.get(values)
  if (!scope) scopes.set(values, (scope = fork({ values })))
  return scope
}
```

```astro
---
// src/pages/index.astro
import { allSettled, fork, serialize } from 'effector'
import Counter from '../islands/Counter.tsx'
import { pageOpened } from '../model'

const scope = fork()
await allSettled(pageOpened, { scope })
const values = serialize(scope)
---

<Counter client:load values={values} />
```

```tsx
// src/islands/Counter.tsx
import { Provider, useUnit } from 'effector-react'
import { $count, increment } from '../model'
import { getScope, type Values } from '../scope'

function Content() {
  const [count, onIncrement] = useUnit([$count, increment])
  return <button onClick={() => onIncrement()}>{count}</button>
}

export default function Counter({ values }: { values: Values }) {
  return (
    <Provider value={getScope(values)}>
      <Content />
    </Provider>
  )
}
```

## Острова на других фреймворках

- **Vue:** передайте скоуп в хуки, `useUnit($count, { scope: getScope(props.values) })`. Нужен `effector-vue` 23.3 или новее: в старых версиях `useUnit` не замечает опцию, а `useVModel` падает с ошибкой.
- **Svelte:** возьмите `src/lib/scope.ts` со страницы про [Svelte](./svelte.md) и вызовите `provideScope` в острове:

  ```svelte
  <script lang="ts">
    import { provideScope } from '../lib/scope'
    import { getScope, type Values } from '../scope'

    let { values }: { values: Values } = $props()
    // svelte-ignore state_referenced_locally
    provideScope(getScope(values))
  </script>
  ```

## Что учесть

- Юниты между строками `---` создаются заново при каждом рендере страницы. Импортируйте их из файла `.ts`.
- Остров Vue или Svelte с `transition:persist` после перехода через `<ClientRouter />` остаётся со скоупом прошлой страницы.
- Если стор изменился до того, как появился остров с `client:visible`, React и Vue сообщают в консоли о расхождении. Значение на экране верное.

Какие сторы нельзя отправлять: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
