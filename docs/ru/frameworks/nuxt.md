# Nuxt

Модуль добавляет sid, создаёт скоуп на каждый запрос, передаёт его компонентам и кладёт значения в payload. Нужны Nuxt 4.5 и `effector-vue` 23.2 или новее.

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

В `$effectorScope` лежит скоуп запроса. В браузере он один на весь визит.

```ts
// app/model.ts
type User = { name: string }

export const loadUserFx = createEffect(() => $fetch<User>('/api/user'))

export const pageOpened = createEvent()

export const $user = createStore<User | null>(null)

$user.on(loadUserFx.doneData, (_, user) => user)

sample({ clock: pageOpened, target: loadUserFx })
```

```vue
<!-- app/pages/index.vue -->
<script setup lang="ts">
import { $user, pageOpened } from '~/model'

const { $effectorScope: scope } = useNuxtApp()
await callOnce(() => allSettled(pageOpened, { scope }))
const user = useUnit($user)
</script>

<template>
  <h1>{{ user?.name }}</h1>
</template>
```

`useUnit` берёт скоуп сам. Страница из `routeRules` с `prerender`, `swr` или `isr` тоже передаёт свои значения: и при первой загрузке, и при переходе.

## Автоимпорты

Эти функции не нужно импортировать:

- из `effector`: `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`, `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`
- из `effector-vue/composition`: `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`

В папке `shared` TypeScript их не видит. Импортируйте их там из `effector`.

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
- `scope: false` нужен проекту, который создаёт скоупы сам.

Какие значения отправляются и в каком виде: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
