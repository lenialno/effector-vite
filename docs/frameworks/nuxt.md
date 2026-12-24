---
description: 'The Nuxt module makes an effector scope for every request and brings its values to the browser. Install, load data, auto imports and options.'
---

# Nuxt

Stores that the server has filled keep their values in the browser, and you only load the data. The module does the rest: it adds sids, makes a scope for every request, provides it to components and puts its values into the payload.

It needs Nuxt 4.5 and `effector-vue` 23.2 or newer.

## Install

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

## Load data on the server

`$effectorScope` is the scope of the request. In the browser it is one scope for the whole visit. With `ssr: false` the module makes no scope, set `effector: { scope: true }` to get it.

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

In a new project replace `<NuxtWelcome />` with `<NuxtPage />` in `app/app.vue`, and add the API that the example calls:

```ts
// server/api/users/[id].ts
export default defineEventHandler(event => {
  const id = getRouterParam(event, 'id')
  return { name: `User ${id}` }
})
```

`useUnit` takes the scope by itself.

`mode: 'navigation'` loads the data every time the page opens. A change of the query alone, `/user/1?tab=2`, does not open the page again. Without the mode `callOnce` loads each user only once.

The store keeps users by id. After quick clicks answers may come in any order, and the page still shows its own user. Keep the id in the key too: before Nuxt 4.7 the second page without it waits for the request of the first one and does not send its own.

### Prerendered pages

A page from `routeRules` with `prerender`, `swr` or `isr` brings its values too, both on the first load and on navigation. But on navigation `callOnce` calls the API again. To avoid this request, replace `callOnce` with `useAsyncData` and put the id in the key:

```ts
await useAsyncData(`user-${id}`, async () => {
  await load()
  return true
})
```

### A store at its default

On a page with `prerender`, `swr` or `isr` a store that the server left at its default is not sent, and after a click it keeps the value of the previous page. `$users` keeps values by id, so the page never shows another user. Set any other store that the page fills before the request, and then its value is always sent:

```ts
const load = async () => {
  await allSettled($discount, { scope, params: 0 })
  await allSettled(pageOpened, { scope, params: id })
}
```

After quick clicks a late answer of another page may still change such a store. If this does not suit you, keep its values by id too.

## Auto imports

These functions need no import in `app`:

- from `effector`: `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`, `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`
- from `effector-vue/composition`: `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`

In `shared` and `server` import them. Without an import TypeScript does not see them there, and on the server they may not exist. In `server` the function `createEvent` without an import comes from h3.

## Options

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@lenialno/effector-vite/nuxt'],
  effector: {
    factories: ['./app/shared/createCounter'],
  },
})
```

The [options of the plugin](../guide/options.md) work here, except `autoImports`. In Nuxt it is `true` or `false`:

- `autoImports: false` turns auto imports off.
- `scope: false` is for a project that makes scopes itself. The default is the value of `ssr`.

Which values are sent and in what form: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser).
