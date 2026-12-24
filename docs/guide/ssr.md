---
description: 'How values of effector stores get from the server to the browser: a scope for every request, the code for each framework and what is sent.'
---

# Server rendering

The server fills stores, and the browser has to start with the same values. The plugin adds sids, by which values find their stores. A scope carries the values in three steps:

1. The server calls `fork()` for every request and waits for `allSettled`.
2. It renders the page with this scope and writes `serialize(scope)` into it.
3. The browser calls `fork({ values })` with these values.

In [Vike](../frameworks/vike.md) and [Nuxt](../frameworks/nuxt.md) the package does these steps, and you only call `allSettled`. In other frameworks the application does them. The code is on these pages:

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

## What goes to the browser

Vike and Nuxt send every changed store that has a sid. With your own server `serialize(scope)` does the same. Derived stores, from `combine` for example, are not sent: the browser computes them itself.

::: danger Secrets
Set `serialize: 'ignore'` for a store with a token, a cookie or other data that the user must not see.

A store with an error may send its message and its own fields to the browser, and an error of a database may have SQL and parameters there. In SvelteKit the page answers with status 500. So send only what the page shows:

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

What happens to values in Vike and Nuxt:

- `Date`, `Map`, `Set` and `BigInt` keep their type. Nuxt keeps `URL` too.
- Any other object with `toJSON` becomes what it returns, any other instance of a class becomes a plain object. In Nuxt a [payload plugin](https://nuxt.com/docs/4.x/api/composables/use-nuxt-app#payload) keeps the class.
- A store with a value that cannot be sent, a function for example, is left out, and the server prints its sid.
- An error keeps `name`, `message`, `code`, `status`, `data` and other fields of its own, also when there are headers in them. The stack, `cause` and the fields `request`, `config` and `options` stay on the server, and `response` keeps only its status and data.

### A store at its default

A store that the server left at its default is not sent. On navigation the browser keeps the old value: after a logout the page shows the previous user. This happens in Vike, React Router, TanStack Start and SvelteKit, and in Nuxt on pages with `prerender`, `swr` or `isr`. On other pages of Nuxt the load runs in the browser, and a store that it does not set keeps the old value too.

Give the store to `fork`, and its value is always sent:

```ts
const scope = fork({ values: [[$user, null]] })
```

Where to put this line: [Vike](../frameworks/vike.md#a-store-at-its-default), [React Router and TanStack Start](../frameworks/react-router.md#a-store-at-its-default), [SvelteKit](../frameworks/svelte.md#a-store-at-its-default). In Nuxt the module makes the scope, so the store is set [before the load](../frameworks/nuxt.md#a-store-at-its-default).

After a logout wait until the server has ended the session, and then load the whole page with `location.assign('/')`. If the request is still running, the page may show the previous user again.

To stay on the page, reset the stores with an event after the answer: `$user.reset(loggedOut)`. In [SvelteKit](../frameworks/svelte.md#a-store-at-its-default) and [TanStack Start](../frameworks/react-router.md#a-store-at-its-default) the event alone is not enough.

## The model in the examples

Most pages about frameworks use one model, Astro and Nuxt have their own. The event `appStarted` loads an item, and `$item` keeps it:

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

Skip this part if the framework has its own server, SvelteKit or TanStack Start for example. On the pages about React, Vue and Solid `render` returns HTML and values. The template needs a place for both:

```html
<!-- index.html -->
<div id="app"><!--app--></div>
<!--values-->
<script type="module" src="/src/entry-client.ts"></script>
```

Solid also returns `head`, its code is on the page about [Solid](../frameworks/solid.md#server-rendering). In React and Vue escape `<`, or a string from a user could close the script:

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

Put `html` in last. A text from a user may contain `<!--values-->`: in another order the script gets there, and code of the user may run.

In React and Solid the entries are `entry-client.tsx` and `entry-server.tsx`. Write these names in the template and in the second command.

The server and the client are built apart:

```bash
vite build --outDir dist/client
vite build --ssr src/entry-server.ts --outDir dist/server
```

The [guide of Vite](https://vite.dev/guide/ssr) has a dev server and links to complete examples for React, Vue and Solid.

### Dates and other types

JSON has no `Date`, `Map` or `Set`. An `Error` loses its message, and on a `BigInt` `JSON.stringify` throws. A store with such a value needs `serialize: { write, read }`:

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
