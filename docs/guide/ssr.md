# Server rendering

The plugin adds sids, and a scope is up to the application. The steps are the same everywhere:

1. The server calls `fork()` for every request and waits for `allSettled`.
2. It renders the page with this scope and writes `serialize(scope)` into it.
3. The browser calls `fork({values})` with these values.

In [Vike](../frameworks/vike.md) and [Nuxt](../frameworks/nuxt.md) the package makes the scope, writes its values into the page and reads them in the browser. You only call `allSettled`. Other frameworks need a few lines of code:

| Framework                    | Page                                                             |
| ---------------------------- | ---------------------------------------------------------------- |
| React                        | [React](../frameworks/react.md)                                  |
| React Router, TanStack Start | [React Router and TanStack Start](../frameworks/react-router.md) |
| Vue                          | [Vue](../frameworks/vue.md)                                      |
| Solid, SolidStart            | [Solid](../frameworks/solid.md)                                  |
| Svelte, SvelteKit            | [Svelte](../frameworks/svelte.md)                                |
| Astro                        | [Astro](../frameworks/astro.md)                                  |

::: warning One scope for one request
Never keep a scope in a variable of a module on the server. Requests of different users would share it.
:::

## The model in the examples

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

## Your own server

On the pages about React, Vue and Solid `render` returns HTML and values. The template needs a place for both, before the client entry:

```html
<!-- index.html -->
<div id="app"><!--app--></div>
<!--values-->
<script type="module" src="/src/entry-client.ts"></script>
```

Escape `<`, or a string from a user could close the script:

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

The server and the client are built apart:

```bash
vite build --outDir dist/client
vite build --ssr src/entry-server.ts --outDir dist/server
```

A complete server is in the [guide of Vite](https://vite.dev/guide/ssr).

### Dates and other types

JSON has no `Date`, `Map` or `Set`. A store with such a value needs `serialize: {write, read}`:

```ts
const $openedAt = createStore(new Date(0), {
  serialize: {
    write: date => date.toISOString(),
    read: json => new Date(json as string),
  },
})
```

### Types

Describe the variable once:

```ts
// src/env.d.ts
interface Window {
  __VALUES__: Record<string, unknown>
}
```

## What goes to the browser

Vike and Nuxt send every changed store that has a sid. With your own server `serialize(scope)` does the same.

::: danger Secrets
Set `serialize: 'ignore'` for a store with a token or other data that the user must not see.
:::

What happens to values in Vike and Nuxt:

- `Date`, `Map`, `Set` and `BigInt` keep their type.
- An object with `toJSON` becomes what it returns, another instance of a class becomes a plain object. In Nuxt a [payload plugin](https://nuxt.com/docs/4.x/api/composables/use-nuxt-app#payload) keeps the class.
- A store with a value that cannot be sent, a function for example, is left out, and the server prints its sid.
- An error keeps `name`, `message`, `code`, `status`, `data` and other fields of its own. The stack, `cause`, the request and its headers stay on the server.
