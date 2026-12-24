# Серверный рендеринг

Плагин добавляет sid, а скоуп создаёт само приложение. Шаги везде одинаковы:

1. Сервер вызывает `fork()` на каждый запрос и ждёт `allSettled`.
2. Рендерит страницу с этим скоупом и записывает в неё `serialize(scope)`.
3. Браузер вызывает `fork({values})` с этими значениями.

В [Vike](../frameworks/vike.md) и [Nuxt](../frameworks/nuxt.md) пакет сам создаёт скоуп, записывает его значения в страницу и читает их в браузере. Вам остаётся вызвать `allSettled`. В остальных фреймворках нужно несколько строк кода:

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

## Модель в примерах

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

На страницах про React, Vue и Solid функция `render` возвращает HTML и значения. В шаблоне нужно место для обоих, до клиентского входа:

```html
<!-- index.html -->
<div id="app"><!--app--></div>
<!--values-->
<script type="module" src="/src/entry-client.ts"></script>
```

Экранируйте `<`, иначе строка от пользователя может закрыть скрипт:

```ts
const { html, values } = await render(id)
const json = JSON.stringify(values).replace(/</g, '\\u003c')
const page = template
  .replace('<!--app-->', () => html)
  .replace(
    '<!--values-->',
    () => `<script>window.__VALUES__ = ${json}</script>`,
  )
```

Сервер и клиент собираются отдельно:

```bash
vite build --outDir dist/client
vite build --ssr src/entry-server.ts --outDir dist/server
```

Полный пример сервера есть в [руководстве Vite](https://vite.dev/guide/ssr).

### Даты и другие типы

В JSON нет `Date`, `Map` и `Set`. Стору с таким значением нужен `serialize: {write, read}`:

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

## Что уходит в браузер

Vike и Nuxt отправляют каждый изменённый стор, у которого есть sid. На своём сервере то же самое делает `serialize(scope)`.

::: danger Секреты
Для стора с токеном или другими данными, которые нельзя показывать пользователю, поставьте `serialize: 'ignore'`.
:::

Что происходит со значениями в Vike и Nuxt:

- `Date`, `Map`, `Set` и `BigInt` сохраняют тип.
- Объект с `toJSON` превращается в то, что вернул этот метод, а другой экземпляр класса становится простым объектом. В Nuxt класс сохранит [payload-плагин](https://nuxt.com/docs/4.x/api/composables/use-nuxt-app#payload).
- Стор со значением, которое нельзя передать, например с функцией, пропускается, а сервер печатает его sid.
- У ошибки остаются `name`, `message`, `code`, `status`, `data` и другие собственные поля. Стек, `cause`, запрос и его заголовки остаются на сервере.
