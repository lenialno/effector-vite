---
description: 'effector in a Vue application on Vite 8: the config, units in components, and server rendering with values of stores in the browser.'
---

# Vue

Add the plugin, and units get sids and names, in `.ts` files and in `<script>` of components. An application without a server needs nothing else. For a Nuxt project take the [module](./nuxt.md) instead.

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vue()],
})
```

Bindings are in `effector-vue`:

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

## Server rendering

The server makes a scope, fills it and returns HTML with its values. The browser makes a scope from these values. The model and the way values get into HTML are in [Server rendering](../guide/ssr.md).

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

A subscription in `<script>` or `<script setup>`, `$store.watch(...)` for example, may run twice in dev after an edit of the component or of a model that it imports. In `<script setup>` it also stays after the component is gone, in production too. Keep it in a `.ts` file.
