---
description: 'Как выпустить библиотеку на effector с sid внутри: плагин для Rolldown и tsdown.'
---

# Rolldown и tsdown

Сторам библиотеки тоже нужны sid, а плагин для Vite по умолчанию пропускает `node_modules`. Соберите библиотеку с этим плагином, и sid попадут прямо в пакет. Пользователям не придётся его обрабатывать.

Трансформация та же, что и в плагине для Vite, а сам Vite здесь не нужен.

Если библиотека экспортирует функции, которые создают юниты, пользователи добавляют её имя в [`factories`](../guide/factories.md): `effector({ factories: ['my-library'] })`.

::: code-group

```ts [rolldown.config.ts]
import effector from '@lenialno/effector-vite/rolldown'

export default {
  input: 'src/index.ts',
  external: ['effector'],
  plugins: [effector()],
}
```

```ts [tsdown.config.ts]
import effector from '@lenialno/effector-vite/rolldown'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: 'src/index.ts',
  plugins: [effector()],
})
```

:::

Здесь работают все [опции](../guide/options.md), кроме `hmr`.

Добавьте `effector` в `peerDependencies`. Для tsdown этого хватает, а Rolldown нужен ещё `external`, как в примере. Вторая копия effector в бандле ломает скоупы.
