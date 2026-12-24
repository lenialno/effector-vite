# Быстрый старт

Плагин добавляет юнитам effector [sid](./sids.md) и имя, пока Vite собирает проект. Без sid не работает серверный рендеринг, а имена помогают в логах и devtools.

## Установка

::: code-group

```bash [npm]
npm install -D @lenialno/effector-vite
```

```bash [pnpm]
pnpm add -D @lenialno/effector-vite
```

```bash [yarn]
yarn add -D @lenialno/effector-vite
```

```bash [bun]
bun add -D @lenialno/effector-vite
```

:::

Нужны Vite 8, effector 23.4 или новее и Node 20.19 либо 22.12 и новее. С Vike пакет ставится в `dependencies`, подробнее на странице [Vike](../frameworks/vike.md).

::: tip Новая версия не ставится?
pnpm и Yarn пропускают версии младше суток. Подождите день или укажите точную версию, `pnpm add -D @lenialno/effector-vite@0.1.1`. В Yarn её нужно ещё добавить в `npmPreapprovedPackages`, а в pnpm со своим `minimumReleaseAge` в `minimumReleaseAgeExclude`.
:::

## Подключение

```ts
// vite.config.ts
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), react()],
})
```

Место в списке не важно.

::: tip Nuxt
Для Nuxt есть [модуль](../frameworks/nuxt.md), он заменяет плагин и создаёт скоуп на каждый запрос.
:::

## Проверка

Выведите sid стора из `createStore` в браузере или на сервере:

```ts
import { createStore } from 'effector'

const $count = createStore(0)
console.log($count.sid, $count.shortName)
// Yiiho7fo $count
```

Без плагина sid равен `null`. У стора из `$store.map()` sid нет и с плагином: его значение вычисляется заново.

## Если в проекте есть Babel или SWC

Уберите `effector/babel-plugin` или `@effector/swc-plugin`. Две трансформации в одном проекте дают юниту два sid. Шаги описаны в разделе [Переход с Babel или SWC](./migration.md).

## Что дальше

- [Серверный рендеринг](./ssr.md): скоуп на каждый запрос и его значения в браузере.
- [Фабрики](./factories.md): функции, которые создают юниты.
- [Опции](./options.md)
