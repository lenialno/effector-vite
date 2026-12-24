---
description: 'effector in islands of Astro: a page fills stores on the server, and its islands share one scope in the browser.'
---

# Astro

A page of Astro fills stores on the server, and islands show them in the browser. The plugin adds sids, by which an island finds the values. Two more things are needed: a file that makes the scope, and a prop with the values. The plugin works with Astro 7: Astro 6 has Vite 7.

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

The islands here are in React. They need its integration, effector and its bindings:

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

The page computes the values and gives them to every island as a prop. All islands of a page share a scope. Astro serializes `Date`, `Map` and `Set` in props by itself.

The page and the island take units from one model:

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

## Islands of other frameworks

- **Vue:** pass the scope to hooks, `useUnit($count, { scope: getScope(props.values) })`. It needs `effector-vue` 23.3 or newer: in older versions `useUnit` ignores the option, and `useVModel` throws an error.
- **Svelte:** take `src/lib/scope.ts` from the page about [Svelte](./svelte.md) and call `provideScope` in the island:

  ```svelte
  <script lang="ts">
    import { provideScope } from '../lib/scope'
    import { getScope, type Values } from '../scope'

    let { values }: { values: Values } = $props()
    // svelte-ignore state_referenced_locally
    provideScope(getScope(values))
  </script>
  ```

## Keep in mind

- Units between the `---` lines are created again every time the page is rendered. Import them from a `.ts` file.
- An island of Vue or Svelte with `transition:persist` keeps the scope of the previous page after a move with `<ClientRouter />`.
- If a store changes before an island with `client:visible` appears, React and Vue report a mismatch in the console. The value on the screen is right.

Which stores must not be sent: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser).
