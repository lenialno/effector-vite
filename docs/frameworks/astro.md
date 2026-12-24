# Astro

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

A page computes the values and gives them to every island as a prop. All islands of a page share a scope. Astro serializes `Date`, `Map` and `Set` in props by itself.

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
import {allSettled, fork, serialize} from 'effector'
import Counter from '../islands/Counter.tsx'
import {pageOpened} from '../model'

const scope = fork()
await allSettled(pageOpened, {scope})
const values = serialize(scope)
---

<Counter client:load values={values} />
```

```tsx
// src/islands/Counter.tsx
import { Provider, useUnit } from 'effector-react'
import { $count, inc } from '../model'
import { getScope, type Values } from '../scope'

function Content() {
  const [count, onInc] = useUnit([$count, inc])
  return <button onClick={() => onInc()}>{count}</button>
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

- **Vue:** pass the scope to hooks, `useUnit($count, {scope: getScope(props.values)})`. It needs `effector-vue` 23.3 or newer: older versions ignore the option.
- **Svelte:** take `src/lib/scope.ts` from the page about [Svelte](./svelte.md) and call `provideScope` in the island:

  ```svelte
  <script lang="ts">
    import {provideScope} from '../lib/scope'
    import {getScope, type Values} from '../scope'

    let {values}: {values: Values} = $props()
    // svelte-ignore state_referenced_locally
    provideScope(getScope(values))
  </script>
  ```

## Keep in mind

Units between the `---` lines are created again for every request. Import them from a `.ts` file.
