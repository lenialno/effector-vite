# React Router and TanStack Start

::: code-group

```ts [React Router]
import effector from '@lenialno/effector-vite'
import { reactRouter } from '@react-router/dev/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), reactRouter()],
})
```

```ts [TanStack Start]
import effector from '@lenialno/effector-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), tanstackStart(), react()],
})
```

:::

A loader makes a scope and returns its values. The component makes a scope from them. In the browser a navigation adds new values to the current ones, so stores of the previous page stay. A store with `serialize: 'ignore'` goes back to its default.

The model is in [Server rendering](../guide/ssr.md#the-model-in-the-examples), and `Page` is your component that reads stores with `useUnit`. React Router keeps these files in `app/`, TanStack Start in `src/`.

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

## The scope of a page

```ts
// app/scope.ts
import { fork, serialize } from 'effector'
import type { Scope } from 'effector'
import { useEffect, useMemo } from 'react'

let clientScope: Scope | undefined

export function useScope(values: Record<string, unknown>) {
  const scope = useMemo(
    () =>
      fork({
        values: { ...(clientScope && serialize(clientScope)), ...values },
      }),
    [values],
  )
  // an effect runs only in the browser and only for the scope on the page
  useEffect(() => {
    clientScope = scope
  }, [scope])
  return scope
}
```

## React Router

```tsx
// app/routes/home.tsx
import { allSettled, fork, serialize } from 'effector'
import { Provider } from 'effector-react'
import type { LoaderFunctionArgs } from 'react-router'
import { appStarted } from '../model'
import { Page } from '../Page'
import { useScope } from '../scope'
import type { Route } from './+types/home'

export async function loader({ request }: LoaderFunctionArgs) {
  const id = Number(new URL(request.url).searchParams.get('id'))
  const scope = fork()
  await allSettled(appStarted, { scope, params: { id } })
  return { values: serialize(scope) }
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <Provider value={useScope(loaderData.values)}>
      <Page />
    </Provider>
  )
}
```

The page opens at `/?id=1`.

## TanStack Start

The same loader goes to `createFileRoute`, and the component takes the values from `Route.useLoaderData()`:

```tsx
// src/routes/index.tsx
import { createFileRoute } from '@tanstack/react-router'
import { allSettled, fork, serialize } from 'effector'
import { Provider } from 'effector-react'
import { appStarted } from '../model'
import { Page } from '../Page'
import { useScope } from '../scope'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>) => ({
    id: Number(search.id),
  }),
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ deps: { id } }) => {
    const scope = fork()
    await allSettled(appStarted, { scope, params: { id } })
    return { values: serialize(scope) }
  },
  component: Home,
})

function Home() {
  const { values } = Route.useLoaderData()
  return (
    <Provider value={useScope(values)}>
      <Page />
    </Provider>
  )
}
```

On a navigation this loader runs in the browser, and so do the effects of the model. To keep them on the server, make the scope in a server function:

```tsx
import { createServerFn } from '@tanstack/react-start'

const loadValues = createServerFn()
  .validator((id: number) => id)
  .handler(async ({ data: id }) => {
    const scope = fork()
    await allSettled(appStarted, { scope, params: { id } })
    return serialize(scope)
  })

export const Route = createFileRoute('/')({
  // the rest is the same
  loader: async ({ deps: { id } }) => ({
    values: await loadValues({ data: id }),
  }),
})
```

::: warning Units in a route file
TanStack Start moves the component of a route to a separate chunk that loads after the loader. A store that only the component uses does not exist yet when the loader runs, and its value is lost. Keep units in a model file, or turn the splitting off:

```ts
tanstackStart({ router: { codeSplittingOptions: { defaultBehavior: [] } } })
```

:::
