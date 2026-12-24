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

Юниты работают и в файлах `.ts`, и в `<script>` компонентов. Привязки лежат в `effector-vue`:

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

Для проекта на Nuxt есть [модуль](./nuxt.md).

## Серверный рендеринг

Модель и то, как значения попадают в HTML, описаны на странице [Серверный рендеринг](../guide/ssr.md).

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

`useUnit` находит скоуп сам:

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

## Что учесть

Подписка в обычном `<script>`, например `$store.watch(...)`, дублируется в dev после правки компонента или модели, которую он импортирует. Держите её в файле `.ts`.
