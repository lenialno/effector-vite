---
description: 'effector in Svelte 5 and SvelteKit on Vite 8: stores in components with a scope, and values of stores from the server in the browser.'
---

# Svelte

Add the plugin, and units get sids and names, in `.ts` files and in scripts of components. effector has no bindings for Svelte 5 with scopes, so components read stores through one file, which is below. SvelteKit needs a few files more, and then values of stores get from the server to the browser.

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
  // keep the options that sveltekit() has in your project
  plugins: [effector(), sveltekit()],
})
```

:::

Install effector too:

::: code-group

```bash [npm]
npm install effector
```

```bash [pnpm]
pnpm add effector
```

```bash [yarn]
yarn add effector
```

```bash [bun]
bun add effector
```

:::

## Stores in components

This file gives a scope to components, reads stores and calls events in it:

```ts
// src/lib/scope.ts
import { createWatch, scopeBind } from 'effector'
import type { EventCallable, Scope, Store } from 'effector'
import { getContext, setContext } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'

const SCOPE_KEY = Symbol.for('effector-scope')

/** call it in the script of the root component */
export const provideScope = (scope: Scope) => setContext(SCOPE_KEY, scope)

export function getScope(): Scope {
  const scope = getContext<Scope | undefined>(SCOPE_KEY)
  if (!scope) throw Error('no effector scope: call provideScope() in a parent')
  return scope
}

/** `const count = useStore($count)`, then `count.current` */
export function useStore<Value>(store: Store<Value>) {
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

export const useEvent = <Payload>(event: EventCallable<Payload>) =>
  scopeBind(event, { scope: getScope() })
```

Svelte does not allow names that start with `$` in components and in `.svelte.ts` files. Keep models in `.ts` files and rename a store in the import. The model is the one from [Server rendering](../guide/ssr.md#the-model-in-the-examples) in `src/lib/model.ts`, with two more units:

```ts
// src/lib/model.ts
export const increment = createEvent()

export const $count = createStore(0)

$count.on(increment, count => count + 1)
```

```svelte
<!-- src/lib/Counter.svelte -->
<script lang="ts">
  import { $count as countStore, increment } from '#lib/model.ts'
  import { useEvent, useStore } from '#lib/scope.ts'

  const count = useStore(countStore)
  const onIncrement = useEvent(increment)
</script>

<button onclick={() => onIncrement()}>{count.current}</button>
```

Without SvelteKit the root component makes the scope:

```svelte
<!-- src/App.svelte -->
<script lang="ts">
  import { fork } from 'effector'
  import { provideScope } from '#lib/scope.ts'
  import Counter from './lib/Counter.svelte'

  provideScope(fork())
</script>

<Counter />
```

::: tip `#lib`
`#lib/*` is `./src/lib/*` in `imports` of `package.json`. SvelteKit 3 has it already. In a project from the Svelte template of Vite add it and set `"allowImportingTsExtensions": true` in `tsconfig.app.json`.
:::

## SvelteKit

The examples are for SvelteKit 3. In SvelteKit 2 write `$lib/model` in place of `#lib/model.ts`, the same for the other files, and take the type `Handle` from `@sveltejs/kit`.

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
  const id = url.searchParams.get('id')
  if (id) await allSettled(appStarted, { scope, params: { id: Number(id) } })
  return { values: serialize(scope) }
}
```

If the site has prerendered pages, the build stops at `url.searchParams` in the layout. Move this load to `+page.server.ts` of the page that reads `id`, as in [Data of one page](#data-of-one-page), and leave only `return { values: serialize(scope) }` in the layout.

A component gives the scope to its children:

```svelte
<!-- src/lib/ScopeProvider.svelte -->
<script lang="ts">
  import type { Scope } from 'effector'
  import type { Snippet } from 'svelte'
  import { provideScope } from './scope'

  let { scope, children }: { scope: Scope; children: Snippet } = $props()
  // svelte-ignore state_referenced_locally
  provideScope(scope)
</script>

{@render children()}
```

The root layout makes a new scope when the server sends new values. Stores that the server did not change keep their values, and a store with `serialize: 'ignore'` goes back to its default:

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import { fork, serialize, type Scope } from 'effector'
  import { page } from '$app/state'
  import ScopeProvider from '#lib/ScopeProvider.svelte'

  let { data, children } = $props()
  let previous: Scope | undefined
  const applied = new WeakSet<object>()
  const values = $derived(page.data.values)
  const scope = $derived.by(() => {
    // these are older than what is on the page
    if (previous && (!values || applied.has(values))) return previous
    for (const item of [values, data.values]) if (item) applied.add(item)
    previous = fork({
      values: { ...(previous && serialize(previous)), ...values },
    })
    return previous
  })
</script>

{#key scope}
  <ScopeProvider {scope}>{@render children()}</ScopeProvider>
{/key}
```

With a new scope components under the layout are created again, so text typed into inputs is lost. If a request of the browser is still running, its answer does not get into the new scope.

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

### Data of one page

SvelteKit runs `load` of the layout and of the page at the same time, and the layout serializes the scope before the page has filled its stores. So a page that fills stores returns `values` too. They replace `values` of the layout, and `await parent()` makes sure that its stores are among them. It also runs `load` of the layout again on every navigation to this page:

```ts
// src/routes/items/[id]/+page.server.ts
import { allSettled, serialize } from 'effector'
import { loadItemFx } from '#lib/model.ts'

export async function load({ params, parent, locals: { scope } }) {
  await parent()
  await allSettled(loadItemFx, { scope, params: Number(params.id) })
  return { values: serialize(scope) }
}
```

A click to a page without its own `load` usually asks the server for nothing, and the stores keep the values of the previous page. The layout here runs again only if `id` in the address changes. If this does not suit you, return `values` from that page too and give the stores to `fork`, as in [A store at its default](#a-store-at-its-default). Or reset the stores with an event.

### A store at its default

A store that the server left at its default is not sent, and the page keeps the previous value: the old item on an address that has no item, or the old user after a logout. Give the store to `fork` in `src/hooks.server.ts`, and every answer of the server has its value:

```ts
event.locals.scope = fork({ values: [[$item, null]] })
```

The hook also runs for prerendered pages. If such a page returns `values`, a click to it clears the user in the browser. To keep the user, write `fork(building ? {} : { values: [[$user, null]] })`, with `building` from `$app/env`. In SvelteKit 2 it is in `$app/environment`.

After a logout wait until the server has ended the session, and then load the whole page with `location.assign('/')`. If the request is still running, the page may show the previous user again.

To stay on the page, after the answer call the event that resets the stores and right after it `invalidateAll()` from `$app/navigation`. The event alone is not enough: SvelteKit loads a page when the pointer is over its link, and that page may still have the previous user.

Which stores must not be sent: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser). In SvelteKit `Date`, `Map`, `Set`, `URL` and `BigInt` are sent as they are. If a store holds an `Error`, a function or an instance of another class, the page answers 500. Give such a store `serialize: 'ignore'` or `serialize: { write, read }`.
