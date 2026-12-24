# React Router и TanStack Start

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

Loader создаёт скоуп и возвращает его значения. Компонент создаёт из них свой скоуп. При переходе в браузере новые значения добавляются к текущим, поэтому сторы прошлой страницы сохраняются. Стор с `serialize: 'ignore'` возвращается к значению по умолчанию.

Модель описана на странице [Серверный рендеринг](../guide/ssr.md#модель-в-примерах), а `Page` служит примером вашего компонента, который читает сторы через `useUnit`. В React Router эти файлы лежат в `app/`, в TanStack Start в `src/`.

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

## Скоуп страницы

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

Страница открывается по адресу `/?id=1`.

## TanStack Start

Тот же loader передаётся в `createFileRoute`, а компонент берёт значения из `Route.useLoaderData()`:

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

При переходе этот loader выполняется в браузере, и эффекты модели тоже. Чтобы они остались на сервере, создавайте скоуп в серверной функции:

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

::: warning Юниты в файле маршрута
TanStack Start выносит компонент маршрута в отдельный чанк, который загружается после loader. Стор, который нужен только компоненту, во время loader ещё не создан, и его значение теряется. Держите юниты в файле модели или отключите деление:

```ts
tanstackStart({ router: { codeSplittingOptions: { defaultBehavior: [] } } })
```

:::
