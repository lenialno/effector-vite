# Nuxt

The module adds sids, makes a scope for every request, provides it to components and puts its values into the payload. It needs Nuxt 4.5 and `effector-vue` 23.2 or newer.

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

`$effectorScope` is the scope of the request. In the browser it is one scope for the whole visit.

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

`useUnit` takes the scope by itself. A page from `routeRules` with `prerender`, `swr` or `isr` brings its values too, both on the first load and on navigation.

## Auto imports

These functions need no import:

- from `effector`: `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`, `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`
- from `effector-vue/composition`: `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`

TypeScript does not see them in the `shared` folder, so import them there from `effector`.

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
- `scope: false` is for a project that makes scopes itself.

Which values are sent and in what form: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser).
