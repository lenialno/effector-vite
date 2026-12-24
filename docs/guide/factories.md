---
description: 'Functions that create effector units share sids between calls. The factories option gives each place of a call its own.'
---

# Factories

A factory is a function that creates units. If it is called more than once, list its module in `factories`. Otherwise all its calls get the same sids, and a value from the server may get into the wrong store.

## When it is needed

- The function is called more than once and makes stores whose values go from the server to the browser.
- The function is in another file and subscribes to an event that it does not create. Without the setting the old subscription stays after a [hot update](./hot-updates.md), and the event runs both, the old one and the new one.
- The function creates effects, and tests or the server replace them with `fork({ handlers })`. Without the setting a handler for one call works for all calls.

## Why calls share sids

A sid comes from the place in the code, and all calls of a factory run the same code:

```ts
// src/shared/createCounter.ts
import { createEvent, createStore } from 'effector'

export const createCounter = () => {
  const increment = createEvent()
  const $count = createStore(0)

  $count.on(increment, count => count + 1)

  return { $count, increment }
}
```

```ts
const likes = createCounter()
const views = createCounter() // the same sids as in likes
```

If the server changes only `views`, the browser may show the new value in `likes`.

## Give calls their own sids

Add the module to `factories`:

```ts
effector({
  factories: ['./src/shared/createCounter', '@acme/effector-kit'],
})
```

An item is the name of a package or a path from the root of the project. An alias works too.

## Loops and wrappers

Each place of a call in the code gets its own sids, not each call. Two cases need more:

**A loop or `map`.** All its calls stand in one place and share sids. Take the sid of every store from an argument:

```ts
// src/shared/createCounter.ts
export const createCounter = (id: string) => {
  const $count = createStore(0, { sid: `count-${id}` })
  // the rest is the same
}
```

```ts
const counters = ['likes', 'views'].map(id => createCounter(id))
```

If you replace the handler of an effect, give it a sid of its own too: ``createEffect({ sid: `save-${id}`, handler })``.

**A function of yours that calls a factory.** In `const makeCounter = () => createCounter()` the call of the factory is one place too. Move `makeCounter` to its own file and add this file to `factories`.

## What an item covers

- **The module that the code imports from.** If `src/shared/index.ts` exports the function again, add `./src/shared` as well.
- **The exact name of a package.** `@acme/effector-kit/forms` needs an item of its own. A package from `node_modules` needs sids: [build it with them](../frameworks/rolldown.md), or let the plugin read it, see [Getting started](./getting-started.md#error-store-should-have-sid-or-serialize-ignore). Without sids the setting changes nothing, and there is no warning.
- **Calls in other files.** Calls in the file that declares the function are not covered, so move the function to its own file.

If an item leads to no file, the plugin prints `factory "./src/x" is not found from /project`:

- The dev server reports only paths that start with `./`, `../` or `/`, and aliases of folders from `resolve.alias` that start with `@/`, `~` or `#`.
- A build reports the rest at its end: names of packages, paths without `./`, other aliases and aliases from `tsconfig.json`.

Ignore the message if the item works. A build of the client may report an item that only the server uses, and a build or the dev server may report a module that another plugin makes.

There is no warning when the file exists, but the code imports the function from another module.

## Libraries in the list already

`patronum`, `@farfetched/core`, `@withease/factories`, `effector-action`, `@effector/router`, `@effector-reform/core`, `@effector/reflect`.

::: tip atomic-router
It is not in the list. If the project has it, add it: `factories: ['atomic-router']`. With server rendering also bundle it, or Node loads a second copy of effector: `ssr: { noExternal: ['atomic-router'], resolve: { conditions: ['module', 'import', 'default'] } }`.
:::
