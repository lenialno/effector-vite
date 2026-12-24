# Svelte

::: code-group

```ts [Svelte]
import effector from '@lenialno/effector-vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), svelte()],
})
```

```ts [SvelteKit]
import effector from '@lenialno/effector-vite'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), sveltekit()],
})
```

:::

## Stores in components

effector has no bindings for Svelte 5 with scopes. This file is enough:

```ts
// src/lib/scope.ts
import { createWatch, scopeBind } from 'effector'
import type { EventCallable, Scope, Store } from 'effector'
import { getContext, setContext } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'

const KEY = Symbol.for('effector-scope')

/** call it in the script of the root component */
export const provideScope = (scope: Scope) => setContext(KEY, scope)

export function getScope(): Scope {
  const scope = getContext<Scope | undefined>(KEY)
  if (!scope) throw Error('no effector scope: call provideScope() in a parent')
  return scope
}

/** `const count = useStore($count)`, then `count.current` */
export function useStore<T>(store: Store<T>) {
  const scope = getScope()
  const subscribe = createSubscriber(update =>
    createWatch({ unit: store, scope, fn: update }),
  )
  return {
    get current() {
      subscribe()
      return scope.getState(store)
    },
  }
}

export const useEvent = <T>(event: EventCallable<T>) =>
  scopeBind(event, { scope: getScope() })
```

Svelte does not allow names that start with `$` in components, so rename a store in the import. The model is the one from [Server rendering](../guide/ssr.md#the-model-in-the-examples) in `src/lib/model.ts`, with two more units:

```ts
// src/lib/model.ts
export const inc = createEvent()

export const $count = createStore(0)

$count.on(inc, x => x + 1)
```

```svelte
<!-- src/lib/Counter.svelte -->
<script lang="ts">
  import {$count as countStore, inc} from '#lib/model.ts'
  import {useEvent, useStore} from '#lib/scope.ts'

  const count = useStore(countStore)
  const onInc = useEvent(inc)
</script>

<button onclick={() => onInc()}>{count.current}</button>
```

Without SvelteKit the root component makes the scope:

```svelte
<!-- src/App.svelte -->
<script lang="ts">
  import {fork} from 'effector'
  import {provideScope} from '#lib/scope.ts'
  import Counter from './lib/Counter.svelte'

  provideScope(fork())
</script>

<Counter />
```

::: tip `#lib`
`#lib/*` is `./src/lib/*` in `imports` of `package.json`. SvelteKit 3 has it already. In a project from the Svelte template of Vite add it and set `"allowImportingTsExtensions": true` in `tsconfig.app.json`.
:::

## SvelteKit

The examples are for SvelteKit 3. In SvelteKit 2 the type `Handle` is in `@sveltejs/kit`.

The file `src/lib/scope.ts` from above is needed here too. A hook makes a scope for every request:

```ts
// src/hooks.server.ts
import type { Handle } from '@sveltejs/kit/hooks'
import { fork } from 'effector'

export const handle: Handle = ({ event, resolve }) => {
  event.locals.scope = fork()
  return resolve(event)
}
```

```ts
// src/routes/+layout.server.ts
import { allSettled, serialize } from 'effector'
import { appStarted } from '#lib/model.ts'

export async function load({ url, locals: { scope } }) {
  const id = Number(url.searchParams.get('id'))
  await allSettled(appStarted, { scope, params: { id } })
  return { values: serialize(scope) }
}
```

A component gives the scope to its children:

```svelte
<!-- src/lib/ScopeProvider.svelte -->
<script lang="ts">
  import type {Scope} from 'effector'
  import type {Snippet} from 'svelte'
  import {provideScope} from './scope'

  let {scope, children}: {scope: Scope; children: Snippet} = $props()
  // svelte-ignore state_referenced_locally
  provideScope(scope)
</script>

{@render children()}
```

The root layout makes a new scope when the server sends new values. Stores that the server did not change keep their values, and a store with `serialize: 'ignore'` goes back to its default:

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import {fork, serialize, type Scope} from 'effector'
  import {page} from '$app/state'
  import ScopeProvider from '#lib/ScopeProvider.svelte'

  let {children} = $props()
  let previous: Scope | undefined
  const values = $derived(page.data.values)
  const scope = $derived.by(() => {
    previous = fork({values: {...(previous && serialize(previous)), ...values}})
    return previous
  })
</script>

{#key scope}
  <ScopeProvider {scope}>{@render children()}</ScopeProvider>
{/key}
```

For TypeScript describe the scope:

```ts
// src/app.d.ts
import type { Scope } from 'effector'

declare global {
  namespace App {
    interface Locals {
      scope: Scope
    }
  }
}

export {}
```
