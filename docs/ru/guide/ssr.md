---
description: 'Как значения сторов effector попадают с сервера в браузер: скоуп на каждый запрос, код для каждого фреймворка и что именно отправляется.'
---

# Серверный рендеринг

Сервер заполняет сторы, и браузер должен начать с тех же значений. Плагин добавляет sid, по которым значения находят свои сторы. Значения переносит скоуп, это делается в три шага:

1. Сервер вызывает `fork()` на каждый запрос и ждёт `allSettled`.
2. Рендерит страницу с этим скоупом и записывает в неё `serialize(scope)`.
3. Браузер вызывает `fork({ values })` с этими значениями.

В [Vike](../frameworks/vike.md) и [Nuxt](../frameworks/nuxt.md) эти шаги делает пакет, вам остаётся вызвать `allSettled`. В остальных фреймворках их делает приложение. Код лежит на этих страницах:

| Фреймворк                    | Страница                                                       |
| ---------------------------- | -------------------------------------------------------------- |
| React                        | [React](../frameworks/react.md)                                |
| React Router, TanStack Start | [React Router и TanStack Start](../frameworks/react-router.md) |
| Vue                          | [Vue](../frameworks/vue.md)                                    |
| Solid, SolidStart            | [Solid](../frameworks/solid.md)                                |
| Svelte, SvelteKit            | [Svelte](../frameworks/svelte.md)                              |
| Astro                        | [Astro](../frameworks/astro.md)                                |

::: warning Один скоуп на один запрос
Не храните скоуп на сервере в переменной модуля. Он станет общим для запросов разных пользователей.
:::

## Что уходит в браузер

Vike и Nuxt отправляют каждый изменённый стор, у которого есть sid. На своём сервере то же самое делает `serialize(scope)`. Производные сторы, например из `combine`, не отправляются: браузер вычисляет их сам.

::: danger Секреты
Для стора с токеном, cookie или другими данными, которые нельзя показывать пользователю, поставьте `serialize: 'ignore'`.

Стор с ошибкой может отправить в браузер её сообщение и собственные поля, а у ошибки базы данных там бывают SQL и параметры. В SvelteKit страница ответит статусом 500. Поэтому отправляйте только то, что показывает страница:

```ts
type LoadError = { code?: string }

const $error = createStore<LoadError | null>(null, {
  serialize: {
    write: error => error && { code: error.code },
    read: json => json as LoadError | null,
  },
})

$error.on(loadItemFx.failData, (_, error) => error as LoadError)
```

:::

Что происходит со значениями в Vike и Nuxt:

- `Date`, `Map`, `Set` и `BigInt` сохраняют тип. В Nuxt его сохраняет и `URL`.
- Любой другой объект с `toJSON` превращается в то, что вернул этот метод, а любой другой экземпляр класса становится простым объектом. В Nuxt класс сохранит [payload-плагин](https://nuxt.com/docs/4.x/api/composables/use-nuxt-app#payload).
- Стор со значением, которое нельзя передать, например с функцией, пропускается, а сервер печатает его sid.
- У ошибки остаются `name`, `message`, `code`, `status`, `data` и другие собственные поля, даже если в них есть заголовки. Стек, `cause` и поля `request`, `config` и `options` остаются на сервере, а от `response` уходят только статус и данные.

### Стор со значением по умолчанию

Стор, которому сервер оставил значение по умолчанию, не отправляется. При переходе браузер сохраняет старое значение: после выхода из аккаунта страница показывает прошлого пользователя. Так происходит в Vike, React Router, TanStack Start и SvelteKit, а в Nuxt на страницах с `prerender`, `swr` или `isr`. На остальных страницах Nuxt загрузка идёт в браузере, и стор, который она не записала, тоже сохраняет старое значение.

Передайте стор в `fork`, и его значение будет отправлено всегда:

```ts
const scope = fork({ values: [[$user, null]] })
```

Куда вставить эту строку: [Vike](../frameworks/vike.md#стор-со-значением-по-умолчанию), [React Router и TanStack Start](../frameworks/react-router.md#стор-со-значением-по-умолчанию), [SvelteKit](../frameworks/svelte.md#стор-со-значением-по-умолчанию). В Nuxt скоуп создаёт модуль, поэтому стор задают [до запроса](../frameworks/nuxt.md#стор-со-значением-по-умолчанию).

При выходе из аккаунта дождитесь, пока сервер закончит сессию, и загрузите страницу целиком через `location.assign('/')`. Если запрос ещё не закончился, страница может снова показать прошлого пользователя.

Чтобы остаться на странице, после ответа сбросьте сторы событием: `$user.reset(loggedOut)`. В [SvelteKit](../frameworks/svelte.md#стор-со-значением-по-умолчанию) и [TanStack Start](../frameworks/react-router.md#стор-со-значением-по-умолчанию) одного события мало.

## Модель в примерах

На большинстве страниц про фреймворки одна и та же модель, у Astro и Nuxt свои. Событие `appStarted` загружает элемент, а `$item` его хранит:

```ts
// src/model.ts
import { createEffect, createEvent, createStore, sample } from 'effector'

export type Item = { id: number; title: string }

export const loadItemFx = createEffect(async (id: number): Promise<Item> => {
  const response = await fetch(`https://api.example.com/items/${id}`)
  return response.json()
})

export const appStarted = createEvent<{ id: number }>()

export const $item = createStore<Item | null>(null)

$item.on(loadItemFx.doneData, (_, item) => item)

sample({ clock: appStarted, fn: ({ id }) => id, target: loadItemFx })
```

## Свой сервер

Если у фреймворка свой сервер, например у SvelteKit или TanStack Start, пропустите этот раздел. На страницах про React, Vue и Solid функция `render` возвращает HTML и значения. В шаблоне нужно место для обоих:

```html
<!-- index.html -->
<div id="app"><!--app--></div>
<!--values-->
<script type="module" src="/src/entry-client.ts"></script>
```

Solid возвращает ещё и `head`, код для него есть на странице про [Solid](../frameworks/solid.md#серверныи-рендеринг). В React и Vue экранируйте `<`, иначе строка от пользователя может закрыть скрипт:

```ts
const { html, values } = await render(id)
const json = JSON.stringify(values).replace(/</g, '\\u003c')
const page = template
  .replace(
    '<!--values-->',
    () => `<script>window.__VALUES__ = ${json}</script>`,
  )
  .replace('<!--app-->', () => html)
```

Вставляйте `html` последним. В тексте от пользователя может быть `<!--values-->`: при другом порядке скрипт попадёт туда, и чужой код может выполниться.

В React и Solid файлы входа называются `entry-client.tsx` и `entry-server.tsx`. Укажите эти имена в шаблоне и во второй команде.

Сервер и клиент собираются отдельно:

```bash
vite build --outDir dist/client
vite build --ssr src/entry-server.ts --outDir dist/server
```

В [руководстве Vite](https://vite.dev/guide/ssr) есть dev-сервер и ссылки на полные примеры для React, Vue и Solid.

### Даты и другие типы

В JSON нет `Date`, `Map` и `Set`. У `Error` теряется сообщение, а на `BigInt` `JSON.stringify` бросает ошибку. Стору с таким значением нужен `serialize: { write, read }`:

```ts
const $openedAt = createStore(new Date(0), {
  serialize: {
    write: date => date.toISOString(),
    read: json => new Date(json as string),
  },
})
```

### Типы

Опишите переменную один раз:

```ts
// src/env.d.ts
interface Window {
  __VALUES__: Record<string, unknown>
}
```
