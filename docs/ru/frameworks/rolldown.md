# Rolldown и tsdown

Та же трансформация работает без Vite. Она пригодится для библиотеки: sid попадут прямо в пакет, и пользователям не придётся его обрабатывать.

Если библиотека экспортирует функции, которые создают юниты, пользователи добавляют её имя в [`factories`](../guide/factories.md): `effector({factories: ['my-library']})`.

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

Добавьте `effector` в `external` и в `peerDependencies`. Вторая копия effector в бандле ломает скоупы.
