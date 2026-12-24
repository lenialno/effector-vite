---
description: 'Как заменить effector/babel-plugin или @effector/swc-plugin на effector-vite: команды, конфиг до и после и шаги.'
---

# Переход с Babel или SWC

Плагин заменяет `effector/babel-plugin` и `@effector/swc-plugin`. Проекту нужен Vite 8. Менять нужно конфиг. Sid будут новыми, поэтому сервер и клиент нужно заново собрать вместе.

## Пакеты

::: code-group

```bash [npm]
npm install -D @lenialno/effector-vite

# SWC
npm uninstall @effector/swc-plugin

# Babel: удалите те, что есть в package.json, если они не нужны другим плагинам
npm uninstall @rolldown/plugin-babel @babel/core
```

```bash [pnpm]
pnpm add -D @lenialno/effector-vite

# SWC
pnpm remove @effector/swc-plugin

# Babel: удалите те, что есть в package.json, если они не нужны другим плагинам
pnpm remove @rolldown/plugin-babel @babel/core
```

```bash [yarn]
yarn add -D @lenialno/effector-vite

# SWC
yarn remove @effector/swc-plugin

# Babel: удалите те, что есть в package.json, если они не нужны другим плагинам
yarn remove @rolldown/plugin-babel @babel/core
```

```bash [bun]
bun add -D @lenialno/effector-vite

# SWC
bun remove @effector/swc-plugin

# Babel: удалите те, что есть в package.json, если они не нужны другим плагинам
bun remove @rolldown/plugin-babel @babel/core
```

:::

`effector/babel-plugin` входит в `effector`, удалять его не нужно.

## До и после

::: code-group

```diff [plugin-react]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react({ babel: { plugins: ['effector/babel-plugin'] } })],
+  plugins: [effector(), react()],
 })
```

```diff [plugin-babel]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react'
-import babel from '@rolldown/plugin-babel'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react(), babel({ plugins: ['effector/babel-plugin'] })],
+  plugins: [effector(), react()],
 })
```

```diff [SWC]
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react-swc'
 import { defineConfig } from 'vite'

 export default defineConfig({
-  plugins: [react({ plugins: [['@effector/swc-plugin', {}]] })],
+  plugins: [effector(), react()],
 })
```

:::

::: warning Опция `babel` в plugin-react 6
`@vitejs/plugin-react` 6 игнорирует опцию `babel`. Сборка проходит, но плагин effector не запускается, и sid равны `null`. Об этом сообщает проверка типов в `vite.config.ts`, а на сервере `serialize` печатает `store should have sid`.
:::

## Шаги

1. Уберите из конфига `effector/babel-plugin` или `@effector/swc-plugin`. Две трансформации в одном проекте дают юниту два sid, и один из них теряется.
2. Перенесите `factories`, `addNames`, `addLoc` и `debugSids`. Они значат то же самое.
3. Поменяйте опции, которые отличаются:
   - `forceScope` здесь только `true` или `false`. В SWC это может быть объект, и опция действует ещё и на `@effector/reflect`. Здесь она действует только на хуки: в `reflect`, `variant` и `list` добавьте `useUnitConfig: { forceScope: true }` сами.
   - Замените `reactSsr: true` из `effector/babel-plugin` на `forceScope: true`.
   - Уберите `hmr: 'es'` или `hmr: 'cjs'`: горячие обновления включены по умолчанию. Замените `hmr: 'none'` на `hmr: false`. Любая строка здесь включает горячие обновления.
   - Опций `importName` и `noDefaults` нет. Что делать, зависит от модуля из `importName`:
     - В нём ваши функции, которые создают юниты. Добавьте его в `factories`. Плагин не передаёт им `{ sid, name }`, поэтому они должны работать без второго аргумента: `(defaultState, { sid, name } = {})`. Имя переменной у их юнитов теряется: в `shortName` будет число или имя, которое юнит носит внутри функции.
     - Он только реэкспортирует `createStore` и другие методы effector. Импортируйте их прямо из `effector`: `factories` здесь не поможет, см. [Ограничения](./limits.md).
4. Поставьте `transformLegacyDomainMethods: true`, если в проекте вызывают `domain.createStore()` у домена, который создан не в этом же файле: импортирован, передан параметром или получен из функции. В обоих старых плагинах это включено по умолчанию.
5. Если в проекте есть `atomic-router`, добавьте его: `factories: ['atomic-router']`. В списке `effector/babel-plugin` он есть, здесь его нет. Для серверного рендеринга нужна ещё одна настройка, она описана на странице [Фабрики](./factories.md).
6. Если импорты effector добавляет инструмент вроде unplugin-auto-import, задайте [`autoImports`](./options.md#autoimports). Для `effector/babel-plugin` такая настройка не нужна. Здесь юниты без неё не получат sid, и сборка об этом не предупредит. На сервере `serialize` напечатает `store should have sid`.
7. Соберите заново и сервер, и клиент. Sid будут не такими, как у Babel.

## Если Babel остаётся

Babel может быть нужен другому плагину, например React Compiler. Тогда уберите только плагин effector, остальной конфиг Babel не меняйте.
