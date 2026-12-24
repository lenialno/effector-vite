---
description: 'Модуль для Nuxt создаёт скоуп effector на каждый запрос и переносит его значения в браузер. Установка, загрузка данных, автоимпорты и опции.'
---

# Nuxt

Сторы, которые заполнил сервер, сохраняют значения в браузере, а вам остаётся загрузить данные. Остальное делает модуль: добавляет sid, создаёт скоуп на каждый запрос, передаёт его компонентам и кладёт значения в payload.

Нужны Nuxt 4.5 и `effector-vue` 23.2 или новее.

## Установка

::: code-group

```bash [npm]
npm install effector effector-vue
npm install -D @lenialno/effector-vite
```

```bash [pnpm]
pnpm add effector effector-vue
pnpm add -D @lenialno/effector-vite
```

```bash [yarn]
yarn add effector effector-vue
yarn add -D @lenialno/effector-vite
```

:::

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@lenialno/effector-vite/nuxt'],
})
```

## Загрузка данных на сервере

В `$effectorScope` лежит скоуп запроса. В браузере он один на весь визит. При `ssr: false` модуль не создаёт скоуп. Чтобы он появился, задайте `effector: { scope: true }`.

```ts
// app/model.ts
type User = { name: string }

export const loadUserFx = createEffect((id: string) =>
  $fetch<User>(`/api/users/${id}`),
)

export const pageOpened = createEvent<string>()

export const $users = createStore<Record<string, User>>({})

$users.on(loadUserFx.done, (users, { params: id, result }) => ({
  ...users,
  [id]: result,
}))

sample({ clock: pageOpened, target: loadUserFx })
```

```vue
<!-- app/pages/user/[id].vue -->
<script setup lang="ts">
import { $users, pageOpened } from '~/model'

const { $effectorScope: scope } = useNuxtApp()
const id = String(useRoute().params.id)
const load = () => allSettled(pageOpened, { scope, params: id })

await callOnce(`user-${id}`, load, { mode: 'navigation' })
const users = useUnit($users)
</script>

<template>
  <h1>{{ users[id]?.name }}</h1>
</template>
```

В новом проекте замените `<NuxtWelcome />` на `<NuxtPage />` в `app/app.vue` и добавьте API, к которому обращается пример:

```ts
// server/api/users/[id].ts
export default defineEventHandler(event => {
  const id = getRouterParam(event, 'id')
  return { name: `User ${id}` }
})
```

`useUnit` берёт скоуп сам.

`mode: 'navigation'` загружает данные при каждом открытии страницы. Если изменился только query, `/user/1?tab=2`, страница заново не открывается. Без этого режима `callOnce` загрузит каждого пользователя только один раз.

Стор хранит пользователей по id. После быстрых нажатий ответы могут прийти в любом порядке, и страница всё равно покажет своего пользователя. Id нужен и в ключе: без него до Nuxt 4.7 вторая страница ждёт запрос первой и не отправляет свой.

### Пререндеренные страницы

Страница из `routeRules` с `prerender`, `swr` или `isr` тоже передаёт свои значения: и при первой загрузке, и при переходе. Но при переходе `callOnce` обратится к API ещё раз. Чтобы не повторять запрос, замените `callOnce` на `useAsyncData` с id в ключе:

```ts
await useAsyncData(`user-${id}`, async () => {
  await load()
  return true
})
```

### Стор со значением по умолчанию

На странице с `prerender`, `swr` или `isr` стор, которому сервер оставил значение по умолчанию, не отправляется, и после перехода в нём остаётся значение прошлой страницы. `$users` хранит значения по id, поэтому чужой пользователь на странице не появится. Любой другой стор, который заполняет страница, задайте до запроса, и его значение отправится всегда:

```ts
const load = async () => {
  await allSettled($discount, { scope, params: 0 })
  await allSettled(pageOpened, { scope, params: id })
}
```

После быстрых нажатий опоздавший ответ другой страницы может изменить такой стор. Если это не подходит, тоже храните его значения по id.

## Автоимпорты

Эти функции не нужно импортировать в `app`:

- из `effector`: `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`, `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`
- из `effector-vue/composition`: `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`

В `shared` и `server` импортируйте их. Без импорта TypeScript их там не видит, а на сервере их может не оказаться. В `server` функция `createEvent` без импорта берётся из h3.

## Опции

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@lenialno/effector-vite/nuxt'],
  effector: {
    factories: ['./app/shared/createCounter'],
  },
})
```

Здесь работают [опции плагина](../guide/options.md), кроме `autoImports`. В Nuxt это `true` или `false`:

- `autoImports: false` выключает автоимпорты.
- `scope: false` нужен проекту, который создаёт скоупы сам. По умолчанию значение берётся из опции `ssr`.

Какие значения отправляются и в каком виде: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
