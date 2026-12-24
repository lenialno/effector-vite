---
description: 'effector в loader React Router и TanStack Start: значения сторов с сервера и что происходит с ними при переходе.'
---

# React Router и TanStack Start

Loader заполняет сторы на сервере, а компонент их показывает. Плагин добавляет sid, а хук `useScope` с этой страницы создаёт скоуп из значений loader.

Добавьте `effector()` к своим плагинам, остальной конфиг не меняйте:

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
  const id = new URL(request.url).searchParams.get('id')
  const scope = fork()
  if (id) await allSettled(appStarted, { scope, params: { id: Number(id) } })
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
  validateSearch: (search: Record<string, unknown>): { id?: number } => ({
    id: Number(search.id) || undefined,
  }),
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ deps: { id } }) => {
    const scope = fork()
    if (id) await allSettled(appStarted, { scope, params: { id } })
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
  .validator((id?: number) => id)
  .handler(async ({ data: id }) => {
    const scope = fork()
    if (id) await allSettled(appStarted, { scope, params: { id } })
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
TanStack Start выносит компонент маршрута в отдельный чанк, и loader его не ждёт. При первом посещении стор, который нужен только компоненту, ещё не создан, и его значение теряется. Юнит из файла маршрута, который использует компонент, может быть создан дважды, и его эффекты сработают два раза.

Держите юниты в файле модели и импортируйте его и в файле маршрута, `import '../model'`. Или отключите деление:

```ts
tanstackStart({ router: { codeSplittingOptions: { defaultBehavior: [] } } })
```

:::

## Стор со значением по умолчанию

Loader не возвращает стор, который остался со значением по умолчанию, и страница сохраняет прежнее значение: старый элемент по адресу, где элемента нет, или старого пользователя после выхода из аккаунта. Передайте стор в `fork` внутри loader, и его значение будет отправлено всегда:

```ts
const scope = fork({ values: [[$item, null]] })
```

Что сделать при выходе, описано на странице [Серверный рендеринг](../guide/ssr.md#стор-со-значением-по-умолчанию). Если в TanStack Start вы сбрасываете сторы событием, сразу за ним вызовите `router.clearCache()`, а потом `await router.invalidate()`, где `router` получен из `useRouter()`. Нужны оба вызова: роутер хранит старые ответы loader, и они возвращают прошлого пользователя.

Какие сторы нельзя отправлять: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
