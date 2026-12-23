# Server rendering

The plugin adds sids. A scope is up to the application, and the steps are the same everywhere:

1. The server calls `fork()` for every request and waits for `allSettled`.
2. It renders the page with this scope and writes `serialize(scope)` into it.
3. The browser calls `fork({values})` with these values.

Vike and Nuxt need none of this: the [Vike extension and the Nuxt module](../README.md#vike) do it.

`appStarted`, `pageOpened` and `loadItemFx` below are units of the application.

- [Values in HTML](#values-in-html)
- [React](#react)
- [React Router and TanStack Start](#react-router-and-tanstack-start)
- [Vue](#vue)
- [Solid](#solid)
- [SolidStart](#solidstart)
- [Svelte](#svelte)
- [SvelteKit](#sveltekit)
- [Astro](#astro)

## Values in HTML

Escape `<`, or a string from a user could close the script:

```ts
const json = JSON.stringify(serialize(scope)).replace(/</g, '\\u003c')
const tag = `<script>window.__VALUES__ = ${json}</script>`
```

JSON has no `Date`, `Map` or `Set`. A store with such a value needs `serialize: {write, read}`.

## React

```tsx
// src/entry-server.tsx
export async function render(id: number) {
  const scope = fork()
  await allSettled(appStarted, {scope, params: {id}})
  const html = renderToString(
    <Provider value={scope}>
      <App />
    </Provider>,
  )
  return {html, values: serialize(scope)}
}
```

```tsx
// src/entry-client.tsx
const scope = fork({values: window.__VALUES__})
hydrateRoot(
  document.getElementById('root')!,
  <Provider value={scope}>
    <App />
  </Provider>,
)
```

## React Router and TanStack Start

A loader makes a scope and returns its values. The component makes a scope from them. In the browser a navigation adds new values to the current ones.

```ts
// app/scope.ts
import {fork, serialize} from 'effector'
import type {Scope} from 'effector'
import {useMemo} from 'react'

let clientScope: Scope | undefined

export function useScope(values: Record<string, unknown>) {
  return useMemo(() => {
    if (typeof window === 'undefined') return fork({values})
    clientScope = fork({
      values: {...(clientScope && serialize(clientScope)), ...values},
    })
    return clientScope
  }, [values])
}
```

```tsx
// app/routes/home.tsx
export async function loader({request}: LoaderFunctionArgs) {
  const id = Number(new URL(request.url).searchParams.get('id'))
  const scope = fork()
  await allSettled(appStarted, {scope, params: {id}})
  return {values: serialize(scope)}
}

export default function Home({loaderData}: Route.ComponentProps) {
  return (
    <Provider value={useScope(loaderData.values)}>
      <Page />
    </Provider>
  )
}
```

In TanStack Start the same loader goes to `createFileRoute('/')({loader, component})`, and the component takes the values from `Route.useLoaderData()`.

## Vue

```ts
// src/entry-server.ts
import {EffectorScopePlugin} from 'effector-vue'

export async function render(id: number) {
  const scope = fork()
  await allSettled(appStarted, {scope, params: {id}})
  const app = createSSRApp(App)
  app.use(EffectorScopePlugin({scope}))
  return {html: await renderToString(app), values: serialize(scope)}
}
```

The browser does the same with `fork({values: window.__VALUES__})` and `app.mount('#app')`.

## Solid

```tsx
// src/entry-server.tsx
export async function render(user: string) {
  const scope = fork()
  await allSettled(appStarted, {scope, params: {user}})
  const html = await renderToStringAsync(() => (
    <Provider value={scope}>
      <App />
    </Provider>
  ))
  return {html, head: generateHydrationScript(), values: serialize(scope)}
}
```

```tsx
// src/entry-client.tsx
const scope = fork({values: window.__VALUES__})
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
export default createMiddleware({
  onRequest: async event => {
    const {pathname} = new URL(event.request.url)
    if (pathname.startsWith('/_') || pathname.includes('.')) return
    const scope = fork()
    event.locals.scope = scope
    await allSettled(appStarted, {scope})
  },
})
```

```ts
// src/scope.ts
import {fork} from 'effector'
import type {Scope} from 'effector'
import {getRequestEvent, isServer} from 'solid-js/web'

let clientScope: Scope | undefined

export function getScope(): Scope {
  if (isServer) return (getRequestEvent()!.locals.scope ??= fork())
  return (clientScope ??= fork({values: window.__VALUES__}))
}
```

Wrap the root of `<Router>` in `<Provider value={getScope()}>`. In `src/entry-server.tsx` put the script with the values after `{children}` and before `{scripts}`. Give the path of the middleware to the plugin: `solidStart({middleware: './src/middleware.ts'})`.

## Svelte

effector has no bindings for Svelte 5 with scopes. This file is enough:

```ts
// src/lib/scope.ts
import {createWatch, scopeBind} from 'effector'
import type {EventCallable, Scope, Store} from 'effector'
import {getContext, setContext} from 'svelte'
import {createSubscriber} from 'svelte/reactivity'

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
    createWatch({unit: store, scope, fn: update}),
  )
  return {
    get current() {
      subscribe()
      return scope.getState(store)
    },
  }
}

export const useEvent = <T>(event: EventCallable<T>) =>
  scopeBind(event, {scope: getScope()})
```

Svelte does not allow names that start with `$` in components, so rename a store in the import. `#lib/*` is `./src/lib/*` in `imports` of `package.json`.

```svelte
<script lang="ts">
  import {$count as countStore, inc} from '#lib/model.ts'
  import {useEvent, useStore} from '#lib/scope.ts'

  const count = useStore(countStore)
  const onInc = useEvent(inc)
</script>

<button onclick={() => onInc()}>{count.current}</button>
```

## SvelteKit

It needs `provideScope` from the file above.

```ts
// src/hooks.server.ts
export const handle: Handle = ({event, resolve}) => {
  event.locals.scope = fork()
  return resolve(event)
}
```

```ts
// src/routes/+layout.server.ts
export async function load({locals: {scope}}) {
  await allSettled(appStarted, {scope})
  return {values: serialize(scope)}
}
```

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

## Astro

A page computes the values and gives them to every island as a prop. All islands of a page share a scope. Astro serializes `Date`, `Map` and `Set` in props by itself.

```ts
// src/scope.ts
import {fork} from 'effector'
import type {Scope} from 'effector'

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
  if (!import.meta.env.SSR) return (pageScope ??= fork({values}))
  let scope = scopes.get(values)
  if (!scope) scopes.set(values, (scope = fork({values})))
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
export default function Counter({values}: {values: Values}) {
  return (
    <Provider value={getScope(values)}>
      <Content />
    </Provider>
  )
}
```

An island in Vue passes the scope to hooks, `useUnit($count, {scope: getScope(props.values)})`. An island in Svelte calls `provideScope(getScope(values))`.
