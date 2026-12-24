---
description: 'Как установить плагин, добавить его в конфиг Vite 8 и проверить, что у сторов есть sid.'
---

# Быстрый старт

После этих шагов у юнитов effector в проекте будут [sid](./sids.md) и имя. По sid браузер находит стор, который заполнил сервер, а без него значения с сервера теряются. Имена нужны для логов и devtools, и из них берёт ключ `persist` из effector-storage.

Понадобится один пакет и один плагин в конфиге.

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
pnpm 11 и новее и Yarn 4.15 и новее пропускают версии младше суток. Подождите день или укажите точную версию с npmjs.com: `pnpm add -D @lenialno/effector-vite@<version>`. В Yarn добавьте к команде `--no-time-gate`. Если в pnpm задан свой `minimumReleaseAge`, добавьте эту версию в `minimumReleaseAgeExclude`.

Если pnpm записал версию в `pnpm-workspace.yaml`, закоммитьте и этот файл. Без него установка в CI падает, пока версии не исполнится день.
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

## Если в проекте есть Babel или SWC

Уберите `effector/babel-plugin` или `@effector/swc-plugin`. Две трансформации в одном проекте дают юниту два sid, и один из них теряется. Шаги описаны в разделе [Переход с Babel или SWC](./migration.md).

## Проверка

Выведите sid стора из `createStore` в браузере или на сервере:

```ts
import { createStore } from 'effector'

const $count = createStore(0)
console.log($count.sid, $count.shortName)
// mM_t_9no $count
```

Без плагина sid равен `null`. У стора из `$store.map()` sid нет и с плагином: его значение вычисляется заново.

## Ошибка store should have sid or `serialize: ignore`

effector печатает её, когда `serialize(scope)` встречает изменённый стор без sid. Значение этого стора в браузер не попадает:

```text
serialize: One or more stores dont have sids, their values are omitted
Error: store should have sid or `serialize: ignore`
```

Во второй строке effector 23.4.0 и 23.4.1 печатают `Error: unit trace`.

effector советует плагин для Babel или SWC. Здесь их заменяет effector-vite. Проверьте по порядку:

1. Плагин есть в конфиге, который собирает этот код. У серверной сборки, Vitest и Storybook конфиг может быть свой.
2. Файл импортирует `createStore` прямо из `effector`, и это не `.mdx`. Если импорты добавляет инструмент, включите [`autoImports`](./options.md#autoimports). Остальные случаи описаны на странице [Ограничения](./limits.md).
3. Стор создан доменом, который появился не в этом же файле. Тогда включите [`transformLegacyDomainMethods`](./options.md#transformlegacydomainmethods).
4. Стор пришёл из библиотеки, которая собрана без sid. Плагин пропускает `node_modules`. В своей библиотеке добавьте sid при сборке, см. [Rolldown](../frameworks/rolldown.md). Если библиотека чужая и поставляется в ES-модулях, разрешите плагину её читать:

   ```ts
   // vite.config.ts
   export default defineConfig({
     plugins: [effector({ exclude: /\/node_modules\/(?!.*the-library\/)/ })],
     ssr: { noExternal: ['the-library'] },
     optimizeDeps: { exclude: ['the-library'] },
   })
   ```

   Если в dev страница пустая, а в консоли `does not provide an export named`, библиотека зависит от пакета в CommonJS. Добавьте в `optimizeDeps` пакет, который импортирует сама библиотека, например `dayjs`: `include: ['the-library > dayjs']`.

   Библиотека, которая сама в CommonJS, sid так не получит, и dev с этими настройками не работает.

   Если библиотека экспортирует функции, которые создают юниты, добавьте её имя и в [`factories`](./factories.md).

Если значение браузеру не нужно, поставьте стору `serialize: 'ignore'`.

## Что дальше

- Проект рендерится на сервере: страница [Серверный рендеринг](./ssr.md) показывает, где создать скоуп и как его значения попадают в браузер.
- Функции проекта создают юниты, например `createCounter()`: укажите их модули в [`factories`](./factories.md), иначе у их вызовов будут общие sid.
- Нужно изменить что-то ещё: смотрите [Опции](./options.md).
