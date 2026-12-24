# Factories

A factory is a function that creates units. A sid comes from the place in the code, and all calls of a factory run the same code. So by default they share sids:

```ts
// src/shared/createCounter.ts
import { createEvent, createStore } from 'effector'

export const createCounter = () => {
  const inc = createEvent()
  const $count = createStore(0)

  $count.on(inc, x => x + 1)

  return { $count, inc }
}
```

```ts
const likes = createCounter()
const views = createCounter() // the same sids as in likes
```

Add the module to `factories`, and each call gets its own sids:

```ts
effector({
  factories: ['./src/shared/createCounter', '@acme/effector-kit'],
})
```

An item is the name of a package or a path from the root of the project. An alias works too.

## What an item covers

- **The module that the code imports from.** If `src/shared/index.ts` exports the function again, add `./src/shared` as well.
- **The exact name of a package.** `@acme/effector-kit/forms` needs an item of its own.
- **Calls in other files.** Calls in the file that declares the function are not covered, so move the function to its own file.

## Libraries in the list already

`patronum`, `@farfetched/core`, `@withease/factories`, `effector-action`, `@effector/router`, `@effector-reform/core`, `@effector/reflect`.

::: tip atomic-router
It is not in the list. If the project has it, add it: `factories: ['atomic-router']`. With server rendering also bundle it, or Node loads a second copy of effector: `ssr: {noExternal: ['atomic-router'], resolve: {conditions: ['module', 'import', 'default']}}`.
:::

## When a factory is needed

- The function is called more than once and makes stores whose values go from the server to the browser.
- The function is called right in the arguments of another call, `sample({clock: createTimer(), target})`. Without it the unit stays after a [hot update](./hot-updates.md).
