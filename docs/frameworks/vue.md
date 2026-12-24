# Vue

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vue()],
})
```

Units work in `.ts` files and in `<script>` of components. Bindings are in `effector-vue`:

::: code-group

```bash [npm]
npm install effector effector-vue
```

```bash [pnpm]
pnpm add effector effector-vue
```

```bash [yarn]
yarn add effector effector-vue
```

```bash [bun]
bun add effector effector-vue
```

:::

Is it a Nuxt project? Take the [module](./nuxt.md).

## Server rendering

The model and the way values get into HTML are in [Server rendering](../guide/ssr.md).

```ts
// src/entry-server.ts
import { allSettled, fork, serialize } from 'effector'
import { EffectorScopePlugin } from 'effector-vue/composition'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'
import { appStarted } from './model'

export async function render(id: number) {
  const scope = fork()
  await allSettled(appStarted, { scope, params: { id } })
  const app = createSSRApp(App)
  app.use(EffectorScopePlugin({ scope }))
  return { html: await renderToString(app), values: serialize(scope) }
}
```

```ts
// src/entry-client.ts
import { fork } from 'effector'
import { EffectorScopePlugin } from 'effector-vue/composition'
import { createSSRApp } from 'vue'
import App from './App.vue'

const scope = fork({ values: window.__VALUES__ })
const app = createSSRApp(App)
app.use(EffectorScopePlugin({ scope }))
app.mount('#app')
```

`useUnit` finds the scope by itself:

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { useUnit } from 'effector-vue/composition'
import { $item } from './model'

const item = useUnit($item)
</script>

<template>
  <h1>{{ item?.title }}</h1>
</template>
```

## Keep in mind

A subscription in a plain `<script>`, `$store.watch(...)` for example, doubles in dev after an edit of the component or of a model that it imports. Keep it in a `.ts` file.
