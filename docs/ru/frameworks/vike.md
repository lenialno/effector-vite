---
description: 'Расширение для Vike создаёт скоуп effector на каждый запрос в vike-react, vike-vue и vike-solid и отправляет значения в браузер.'
---

# Vike

Сторы, которые заполнил сервер, сохраняют значения в браузере, а вам остаётся загрузить данные. Остальное делает расширение: создаёт скоуп на каждый запрос, передаёт его компонентам и отправляет значения в браузер.

Есть варианты для `vike-react` 0.6, `vike-vue` 0.9 и `vike-solid` 0.8 или новее, все с `vike` 0.5 или новее.

## Установка

Сервер импортирует расширение во время работы, поэтому пакет ставится в `dependencies`, без `-D`:

::: code-group

```bash [npm]
npm install @lenialno/effector-vite
```

```bash [pnpm]
pnpm add @lenialno/effector-vite
```

```bash [yarn]
yarn add @lenialno/effector-vite
```

```bash [bun]
bun add @lenialno/effector-vite
```

:::

Привязки берутся из `effector-react`, `effector-vue` или `effector-solid`. Установите ту, что нужна.

::: code-group

```ts [vite.config.ts, React]
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), react()],
})
```

```ts [vite.config.ts, Vue]
import effector from '@lenialno/effector-vite'
import vue from '@vitejs/plugin-vue'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), vue()],
})
```

```ts [vite.config.ts, Solid]
import effector from '@lenialno/effector-vite'
import solid from 'vike-solid/vite'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), solid()],
})
```

:::

::: code-group

```ts [+config.ts, React]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeReact from 'vike-react/config'
import vikeEffector from '@lenialno/effector-vite/vike/react/config'

export default {
  extends: [vikeReact, vikeEffector],
} satisfies Config
```

```ts [+config.ts, Vue]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeVue from 'vike-vue/config'
import vikeEffector from '@lenialno/effector-vite/vike/vue/config'

export default {
  extends: [vikeVue, vikeEffector],
} satisfies Config
```

```ts [+config.ts, Solid]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeSolid from 'vike-solid/config'
import vikeEffector from '@lenialno/effector-vite/vike/solid/config'

export default {
  extends: [vikeSolid, vikeEffector],
} satisfies Config
```

:::

Подключайте расширение в корневом конфиге. В `vike-vue` layout, который уже есть на странице, не получит скоуп из конфига отдельной страницы.

## Загрузка данных на сервере

Скоуп лежит в `pageContext.effectorScope`:

```ts
// pages/item/@id/+data.ts
import { allSettled } from 'effector'
import type { PageContextServer } from 'vike/types'
import { loadItemFx } from '../../../model'

export async function data(pageContext: PageContextServer) {
  await allSettled(loadItemFx, {
    scope: pageContext.effectorScope,
    params: Number(pageContext.routeParams.id),
  })
}
```

Компоненты вызывают `useUnit` как обычно. В браузере один скоуп на весь визит. При переходе он берёт сторы, которые изменил сервер, а остальные оставляет.

## `+onCreatePageContext`

Этот хук проекта запускается раньше расширения. Вызывайте в нём `getScope`. В примере `sessionOpened` создан в модели как `createEvent<string | undefined>()`:

```ts
// pages/+onCreatePageContext.server.ts
import { getScope } from '@lenialno/effector-vite/vike'
import { allSettled } from 'effector'
import type { PageContextServer } from 'vike/types'
import { sessionOpened } from '../model'

export async function onCreatePageContext(pageContext: PageContextServer) {
  await allSettled(sessionOpened, {
    scope: getScope(pageContext),
    params: pageContext.headers?.cookie,
  })
}
```

Событие только передаёт cookie. Если её хранит стор, поставьте ему `serialize: 'ignore'`, иначе `HttpOnly` cookie попадёт на страницу.

С этим файлом Vike запрашивает у сервера `pageContext.json` при каждом переходе, даже для страниц без `+data`.

Чтобы подменить обработчики, задайте здесь свой скоуп, пока его никто не прочитал:

```ts
pageContext.effectorScope = fork({ handlers: [[loadItemFx, mock]] })
```

В браузере учитывается только первый, потому что он живёт весь визит.

### Стор со значением по умолчанию

Стор, которому сервер оставил значение по умолчанию, сохраняет в браузере прежнее значение: после выхода из аккаунта страница показывает прошлого пользователя. Передайте стор в свой скоуп в этом хуке до вызова `getScope`, и его значение будет отправлено всегда:

```ts
if (!pageContext.isPrerendering) {
  pageContext.effectorScope = fork({ values: [[$user, null]] })
}
```

Хук выполняется и для пререндеренных страниц. Без условия в такую страницу попадёт `null`, и после перехода на неё в браузере не будет пользователя.

Что ещё сделать после выхода, описано на странице [Серверный рендеринг](../guide/ssr.md#стор-со-значением-по-умолчанию).

## Пререндеринг

Каждая копия `pageContext`, которую вернул `+onPrerenderStart`, например своя для каждого языка, получает отдельный скоуп после этого хука. Это копия исходного скоупа, со значениями и обработчиками. Внутри хука у копии ещё нет `effectorScope`, а `getScope(copy)` останавливает сборку. Загружайте данные для языка в `+data`.

## Что учесть

- В `+Head` и `+title` из `vike-solid` нет `<Provider>`. Читайте стор через `pageContext.effectorScope.getState($user)`.
- Расширение для React ставит `injectScriptsAt: 'HTML_END'`. Со `stream: true` стор может измениться внутри `<Suspense>`, который загрузился позже остальных, и его значение известно только в конце HTML.
- Dev-сервер держит подписки прошлой версии модуля до перезапуска. В браузере они убираются.

Какие значения отправляются и в каком виде: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер).
