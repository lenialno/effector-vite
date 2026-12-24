---
description: 'effector в приложении на Vue и Vite 8: конфиг, юниты в компонентах и серверный рендеринг со значениями сторов в браузере.'
---

# Vue

Добавьте плагин, и юниты получат sid и имена, и в файлах `.ts`, и в `<script>` компонентов. Приложению без сервера больше ничего не нужно. Для проекта на Nuxt возьмите [модуль](./nuxt.md).

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vue()],
})
```

Привязки лежат в `effector-vue`:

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

## Серверный рендеринг

Сервер создаёт скоуп, заполняет его и возвращает HTML вместе со значениями. Браузер создаёт скоуп из этих значений. Модель и то, как значения попадают в HTML, описаны на странице [Серверный рендеринг](../guide/ssr.md).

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

Подписка в `<script>` или `<script setup>`, например `$store.watch(...)`, может сработать в dev дважды после правки компонента или модели, которую он импортирует. В `<script setup>` она остаётся и после удаления компонента, в production тоже. Держите её в файле `.ts`.
